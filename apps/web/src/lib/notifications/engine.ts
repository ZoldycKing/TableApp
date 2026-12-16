import {
  appNotificationDeliveries,
  appNotificationJobs,
  appNotificationRecipes,
  apps,
  db,
  domainEvents,
  fields,
  rows,
} from '@tableapp/db'
import { and, asc, eq, isNull, lte } from 'drizzle-orm'
import {
  APP_PAYMENT_STATUS_FIELD_NAME,
  newId,
  notificationRecipeParamsSchema,
  type NotificationChannel,
  type NotificationEventType,
  type NotificationRecipeKind,
} from '@tableapp/schema'
import {
  resolveChannelCredentials,
  sendEmailNotification,
  sendTelegramNotification,
} from './channels'
import { renderNotificationTemplate, type TemplateContext } from './template'

const BATCH = 20
const MAX_ATTEMPTS = 3

type DomainEventRow = typeof domainEvents.$inferSelect
type RecipeRow = typeof appNotificationRecipes.$inferSelect

function asParams(raw: unknown) {
  const parsed = notificationRecipeParamsSchema.safeParse(raw ?? {})
  return parsed.success ? parsed.data : {}
}

function isEmailLike(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

async function loadTableFields(tableId: string) {
  return db
    .select({ id: fields.id, name: fields.name, type: fields.type })
    .from(fields)
    .where(eq(fields.tableId, tableId))
}

function pickFieldId(
  list: { id: string; name: string; type: string }[],
  preferredId: string | undefined,
  types: string[],
  nameHints: string[],
): string | null {
  if (preferredId && list.some(field => field.id === preferredId)) return preferredId
  const byName = list.find(field => nameHints.some(hint => field.name.toLowerCase().includes(hint)))
  if (byName) return byName.id
  const byType = list.find(field => types.includes(field.type))
  return byType?.id ?? null
}

function cellText(value: unknown): string {
  if (value == null) return ''
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'object' && value && 'label' in value && typeof (value as { label: unknown }).label === 'string') {
    return (value as { label: string }).label
  }
  return ''
}

async function buildContext(input: {
  tableId?: string
  rowId?: string
  data?: Record<string, unknown>
  amountKopecks?: number
  params: ReturnType<typeof asParams>
}): Promise<TemplateContext> {
  let data = input.data ?? {}
  if (input.tableId && input.rowId && !input.data) {
    const [row] = await db
      .select({ data: rows.data })
      .from(rows)
      .where(and(eq(rows.tableId, input.tableId), eq(rows.id, input.rowId), isNull(rows.deletedAt)))
      .limit(1)
    data = (row?.data as Record<string, unknown> | undefined) ?? {}
  }

  const list = input.tableId ? await loadTableFields(input.tableId) : []
  const titleId = pickFieldId(list, input.params.titleFieldId, ['text', 'long_text'], ['назван', 'услуг', 'title'])
  const whenId = pickFieldId(list, input.params.whenFieldId, ['datetime', 'date'], ['когда', 'дата', 'время', 'when'])
  const clientId = pickFieldId(
    list,
    input.params.clientFieldId,
    ['email', 'phone', 'text'],
    ['клиент', 'email', 'почта', 'телефон', 'guest'],
  )

  return {
    title: titleId ? cellText(data[titleId]) : cellText(Object.values(data).find(v => typeof v === 'string')),
    when: whenId ? cellText(data[whenId]) : null,
    amountKopecks: input.amountKopecks ?? null,
    client: clientId ? cellText(data[clientId]) : null,
  }
}

function parseWhenDate(value: string | null | undefined): Date | null {
  if (!value) return null
  const raw = value.trim()
  if (!raw) return null
  const iso = raw.includes('T') || raw.includes(' ')
    ? new Date(raw)
    : /^\d{4}-\d{2}-\d{2}$/.test(raw)
      ? new Date(`${raw}T09:00:00`)
      : new Date(raw)
  return Number.isNaN(iso.getTime()) ? null : iso
}

async function appsForWorkspace(workspaceId: string, appId?: string) {
  if (appId) {
    const [app] = await db
      .select({ id: apps.id, workspaceId: apps.workspaceId })
      .from(apps)
      .where(and(eq(apps.id, appId), eq(apps.workspaceId, workspaceId)))
      .limit(1)
    return app ? [app] : []
  }
  return db
    .select({ id: apps.id, workspaceId: apps.workspaceId })
    .from(apps)
    .where(eq(apps.workspaceId, workspaceId))
}

async function recipesForApp(appId: string, kind?: NotificationRecipeKind) {
  const where = kind
    ? and(eq(appNotificationRecipes.appId, appId), eq(appNotificationRecipes.kind, kind), eq(appNotificationRecipes.enabled, true))
    : and(eq(appNotificationRecipes.appId, appId), eq(appNotificationRecipes.enabled, true))
  return db.select().from(appNotificationRecipes).where(where)
}

async function recordDelivery(input: {
  appId: string
  workspaceId: string
  recipeId: string | null
  channel: NotificationChannel
  status: 'sent' | 'failed' | 'skipped'
  error?: string | null
  recipientHint?: string | null
  preview?: string | null
  idempotencyKey: string
}) {
  try {
    await db.insert(appNotificationDeliveries).values({
      id: newId('notificationDelivery'),
      appId: input.appId,
      workspaceId: input.workspaceId,
      recipeId: input.recipeId,
      channel: input.channel,
      status: input.status,
      error: input.error ?? null,
      recipientHint: input.recipientHint ?? null,
      preview: input.preview ?? null,
      idempotencyKey: input.idempotencyKey,
    })
    return true
  } catch {
    // Уникальный ключ — уже отправляли.
    return false
  }
}

async function deliverMessage(input: {
  appId: string
  workspaceId: string
  recipe: RecipeRow
  text: string
  subject: string
  toOverride?: string | null
  idempotencyKey: string
}): Promise<'sent' | 'failed' | 'skipped' | 'duplicate'> {
  const channel = input.recipe.channel as NotificationChannel
  const credentials = await resolveChannelCredentials(input.appId, input.workspaceId, channel)
  if (!credentials.ok) {
    const wrote = await recordDelivery({
      appId: input.appId,
      workspaceId: input.workspaceId,
      recipeId: input.recipe.id,
      channel,
      status: 'skipped',
      error: credentials.error,
      preview: input.text.slice(0, 240),
      idempotencyKey: input.idempotencyKey,
    })
    return wrote ? 'skipped' : 'duplicate'
  }

  let result
  let recipientHint = credentials.recipientHint
  if (channel === 'email') {
    const to = input.toOverride && isEmailLike(input.toOverride)
      ? input.toOverride
      : credentials.email!.to
    recipientHint = to.includes('@')
      ? `${to.slice(0, 2)}•••@${to.split('@')[1]}`
      : credentials.recipientHint
    result = await sendEmailNotification({ to, subject: input.subject, text: input.text })
  } else {
    result = await sendTelegramNotification({
      botToken: credentials.telegram!.botToken,
      chatId: credentials.telegram!.chatId,
      text: input.text,
    })
  }

  if (result.ok) {
    const wrote = await recordDelivery({
      appId: input.appId,
      workspaceId: input.workspaceId,
      recipeId: input.recipe.id,
      channel,
      status: 'sent',
      recipientHint,
      preview: input.text.slice(0, 240),
      idempotencyKey: input.idempotencyKey,
    })
    return wrote ? 'sent' : 'duplicate'
  }

  const wrote = await recordDelivery({
    appId: input.appId,
    workspaceId: input.workspaceId,
    recipeId: input.recipe.id,
    channel,
    status: 'failed',
    error: result.error,
    recipientHint,
    preview: input.text.slice(0, 240),
    idempotencyKey: input.idempotencyKey,
  })
  return wrote ? 'failed' : 'duplicate'
}

async function enqueueJob(input: {
  appId: string
  workspaceId: string
  recipeId: string
  eventType: NotificationEventType
  payload: Record<string, unknown>
  readyAt: Date
  idempotencyKey: string
}) {
  try {
    await db.insert(appNotificationJobs).values({
      id: newId('notificationJob'),
      appId: input.appId,
      workspaceId: input.workspaceId,
      recipeId: input.recipeId,
      eventType: input.eventType,
      payload: input.payload,
      readyAt: input.readyAt,
      status: 'queued',
      attempts: 0,
      idempotencyKey: input.idempotencyKey,
    })
    return true
  } catch {
    return false
  }
}

async function handleRowEvent(event: DomainEventRow, type: 'row.created' | 'row.updated') {
  const payload = event.payload as {
    appId?: string
    tableId?: string
    rowId?: string
    data?: Record<string, unknown>
  }
  if (!payload.tableId || !payload.rowId) return

  const targets = await appsForWorkspace(event.workspaceId, payload.appId)
  for (const app of targets) {
    const recipes = await recipesForApp(app.id)
    for (const recipe of recipes) {
      const kind = recipe.kind as NotificationRecipeKind
      const params = asParams(recipe.params)

      if (kind === 'request_prepay' && type === 'row.created') {
        const ctx = await buildContext({
          tableId: payload.tableId,
          rowId: payload.rowId,
          data: payload.data,
          params,
        })
        const text = renderNotificationTemplate(recipe.template, ctx)
        await deliverMessage({
          appId: app.id,
          workspaceId: event.workspaceId,
          recipe,
          text,
          subject: 'Запрос предоплаты',
          toOverride: ctx.client,
          idempotencyKey: `${recipe.id}:${event.id}`,
        })
        // Отложенная проверка «предоплата не внесена» через сутки.
        await enqueueJob({
          appId: app.id,
          workspaceId: event.workspaceId,
          recipeId: recipe.id,
          eventType: 'prepay.unpaid',
          payload: {
            tableId: payload.tableId,
            rowId: payload.rowId,
          },
          readyAt: new Date(Date.now() + 24 * 3_600_000),
          idempotencyKey: `${recipe.id}:${payload.rowId}:prepay-check`,
        })
      }

      if (kind === 'reminder_before') {
        const ctx = await buildContext({
          tableId: payload.tableId,
          rowId: payload.rowId,
          data: payload.data,
          params,
        })
        const when = parseWhenDate(typeof ctx.when === 'string' ? ctx.when : null)
        if (!when) continue
        const hours = params.hoursBefore ?? 24
        const readyAt = new Date(when.getTime() - hours * 3_600_000)
        if (readyAt.getTime() <= Date.now() - 60_000) continue
        await enqueueJob({
          appId: app.id,
          workspaceId: event.workspaceId,
          recipeId: recipe.id,
          eventType: 'appointment.approaching',
          payload: {
            tableId: payload.tableId,
            rowId: payload.rowId,
            hoursBefore: hours,
          },
          readyAt,
          idempotencyKey: `${recipe.id}:${payload.rowId}:reminder:${hours}`,
        })
      }
    }
  }
}

async function handlePaymentSucceeded(event: DomainEventRow) {
  const payload = event.payload as {
    appId?: string
    tableId?: string
    rowId?: string
    amountKopecks?: number
  }
  if (!payload.appId) return
  const recipes = await recipesForApp(payload.appId, 'owner_payment')
  for (const recipe of recipes) {
    const params = asParams(recipe.params)
    const ctx = await buildContext({
      tableId: payload.tableId,
      rowId: payload.rowId,
      amountKopecks: payload.amountKopecks,
      params,
    })
    const text = renderNotificationTemplate(recipe.template, ctx)
    await deliverMessage({
      appId: payload.appId,
      workspaceId: event.workspaceId,
      recipe,
      text,
      subject: 'Оплата получена',
      idempotencyKey: `${recipe.id}:${event.id}`,
    })
  }
}

async function processEvent(event: DomainEventRow) {
  const type = event.type as NotificationEventType | string
  if (type === 'row.created' || type === 'row.updated') {
    await handleRowEvent(event, type)
  } else if (type === 'app_payment.succeeded') {
    await handlePaymentSucceeded(event)
  }
  // failed/refunded — пока только в outbox; рецептов на них нет.
}

async function claimEvents(now: Date) {
  return db.transaction(async tx => {
    const pending = await tx
      .select()
      .from(domainEvents)
      .where(isNull(domainEvents.processedAt))
      .orderBy(asc(domainEvents.createdAt))
      .limit(BATCH)
      .for('update', { skipLocked: true })
    for (const event of pending) {
      await tx
        .update(domainEvents)
        .set({ processedAt: now })
        .where(eq(domainEvents.id, event.id))
    }
    return pending
  })
}

async function processJob(job: typeof appNotificationJobs.$inferSelect, now: Date) {
  const [recipe] = await db
    .select()
    .from(appNotificationRecipes)
    .where(eq(appNotificationRecipes.id, job.recipeId))
    .limit(1)
  if (!recipe || !recipe.enabled) {
    await db.update(appNotificationJobs).set({
      status: 'succeeded',
      finishedAt: now,
      lastError: 'Рецепт выключен',
    }).where(eq(appNotificationJobs.id, job.id))
    return 'skipped' as const
  }

  const payload = job.payload as {
    tableId?: string
    rowId?: string
    hoursBefore?: number
  }
  const attempts = job.attempts + 1

  try {
    if (job.eventType === 'appointment.approaching') {
      const params = asParams(recipe.params)
      const ctx = await buildContext({
        tableId: payload.tableId,
        rowId: payload.rowId,
        params,
      })
      const text = renderNotificationTemplate(recipe.template, ctx)
      const outcome = await deliverMessage({
        appId: job.appId,
        workspaceId: job.workspaceId,
        recipe,
        text,
        subject: 'Напоминание о записи',
        toOverride: ctx.client,
        idempotencyKey: `${job.id}:deliver`,
      })
      if (outcome === 'failed') throw new Error('Отправка не удалась')
    }

    if (job.eventType === 'prepay.unpaid') {
      if (!payload.tableId || !payload.rowId) {
        await db.update(appNotificationJobs).set({
          status: 'succeeded',
          attempts,
          finishedAt: now,
        }).where(eq(appNotificationJobs.id, job.id))
        return 'succeeded' as const
      }
      const [row] = await db
        .select({ data: rows.data })
        .from(rows)
        .where(and(eq(rows.tableId, payload.tableId), eq(rows.id, payload.rowId), isNull(rows.deletedAt)))
        .limit(1)
      if (!row) {
        await db.update(appNotificationJobs).set({
          status: 'succeeded',
          attempts,
          finishedAt: now,
          lastError: 'Запись удалена',
        }).where(eq(appNotificationJobs.id, job.id))
        return 'succeeded' as const
      }
      const data = row.data as Record<string, unknown>
      const list = await loadTableFields(payload.tableId)
      const statusField = list.find(field => field.name === APP_PAYMENT_STATUS_FIELD_NAME)
      const status = statusField ? cellText(data[statusField.id]).toLowerCase() : ''
      const paid = status.includes('оплач') || status === 'paid' || status === 'prepaid' || status.includes('предоплат')
      if (paid) {
        await db.update(appNotificationJobs).set({
          status: 'succeeded',
          attempts,
          finishedAt: now,
          lastError: null,
        }).where(eq(appNotificationJobs.id, job.id))
        return 'succeeded' as const
      }
      // Условие «предоплата не внесена» выполнено — публикуем событие для аудита;
      // повторный запрос клиенту не шлём (уже отправили на create).
      const { publishDomainEvent } = await import('./events')
      await publishDomainEvent(job.workspaceId, 'prepay.unpaid', {
        appId: job.appId,
        tableId: payload.tableId,
        rowId: payload.rowId,
        recipeId: recipe.id,
      })
    }

    await db.update(appNotificationJobs).set({
      status: 'succeeded',
      attempts,
      finishedAt: now,
      lastError: null,
    }).where(eq(appNotificationJobs.id, job.id))
    return 'succeeded' as const
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Ошибка отправки'
    const retry = attempts < MAX_ATTEMPTS
    await db.update(appNotificationJobs).set({
      attempts,
      status: retry ? 'queued' : 'failed',
      lastError: message,
      ...(retry
        ? { readyAt: new Date(now.getTime() + attempts * 60_000) }
        : { finishedAt: now }),
    }).where(eq(appNotificationJobs.id, job.id))
    return retry ? 'retried' as const : 'failed' as const
  }
}

/** Один тик движка: outbox → действия/джобы, затем due jobs. */
export async function tickNotificationEngine(now = new Date()) {
  const claimed = await claimEvents(now)
  let eventsProcessed = 0
  for (const event of claimed) {
    try {
      await processEvent(event)
      eventsProcessed += 1
    } catch (error) {
      console.error(
        'notification event failed',
        event.id,
        event.type,
        error instanceof Error ? error.name : '',
      )
      // Вернём в очередь при сбое обработки.
      await db.update(domainEvents).set({ processedAt: null }).where(eq(domainEvents.id, event.id))
    }
  }

  const due = await db
    .select()
    .from(appNotificationJobs)
    .where(and(eq(appNotificationJobs.status, 'queued'), lte(appNotificationJobs.readyAt, now)))
    .orderBy(asc(appNotificationJobs.readyAt), asc(appNotificationJobs.id))
    .limit(BATCH)

  const totals = { events: eventsProcessed, succeeded: 0, retried: 0, failed: 0, skipped: 0 }
  for (const job of due) {
    const result = await processJob(job, now).catch(error => {
      console.error('notification job failed', job.id, error instanceof Error ? error.name : '')
      return null
    })
    if (result === 'succeeded') totals.succeeded += 1
    else if (result === 'retried') totals.retried += 1
    else if (result === 'failed') totals.failed += 1
    else if (result === 'skipped') totals.skipped += 1
  }

  return totals
}
