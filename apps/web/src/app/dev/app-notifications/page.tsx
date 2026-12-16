import { notFound } from 'next/navigation'
import {
  hoursBeforePhrase,
  type NotificationSettingsPublic,
} from '@tableapp/schema'
import { AppNotificationSettings } from '@/components/app-notification-settings'
import { AppSettingsShell } from '@/components/app-settings-shell'
import { PRIVATE_PAGE } from '@/lib/seo'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Dev · Уведомления', ...PRIVATE_PAGE }

const APP_NAME = 'Запись клиентов'

const baseRecipes: NotificationSettingsPublic['recipes'] = [
  {
    id: 'nrc_reminder',
    kind: 'reminder_before',
    enabled: false,
    channel: 'email',
    params: { hoursBefore: 24 },
    template: 'Напоминание: запись {{title}} {{when}}. Ждём вас!',
    updatedAt: '2026-03-15T10:00:00.000Z',
  },
  {
    id: 'nrc_prepay',
    kind: 'request_prepay',
    enabled: false,
    channel: 'email',
    params: {},
    template: 'Здравствуйте! Внесите предоплату за запись {{title}} {{when}}.',
    updatedAt: '2026-03-15T10:00:00.000Z',
  },
  {
    id: 'nrc_owner',
    kind: 'owner_payment',
    enabled: false,
    channel: 'telegram',
    params: {},
    template: 'Оплата получена: {{amount}} за {{title}}.',
    updatedAt: '2026-03-15T10:00:00.000Z',
  },
]

const channelsOff: NotificationSettingsPublic['channels'] = {
  emailEnabled: false,
  ownerEmail: 'owner@studio.ru',
  telegramEnabled: false,
  telegramConfigured: false,
  telegramHint: null,
  telegramChatId: null,
  secretsReady: true,
}

const channelsOn: NotificationSettingsPublic['channels'] = {
  emailEnabled: true,
  ownerEmail: 'owner@studio.ru',
  telegramEnabled: true,
  telegramConfigured: true,
  telegramHint: '9xK2',
  telegramChatId: '123456789',
  secretsReady: true,
}

const emptyLog: NotificationSettingsPublic = {
  channels: channelsOff,
  recipes: baseRecipes,
  deliveries: [],
}

const enabledRecipes: NotificationSettingsPublic = {
  channels: channelsOn,
  recipes: baseRecipes.map(recipe => (
    recipe.kind === 'reminder_before'
      ? { ...recipe, enabled: true, params: { hoursBefore: 2 } }
      : recipe.kind === 'owner_payment'
        ? { ...recipe, enabled: true }
        : recipe
  )),
  deliveries: [
    {
      id: 'ndl_ok',
      recipeKind: 'owner_payment',
      channel: 'telegram',
      status: 'sent',
      error: null,
      recipientHint: '•••6789',
      preview: 'Оплата получена: 1 500 ₽ за Стрижка.',
      createdAt: '2026-03-15T12:30:00.000Z',
    },
  ],
}

const errorLog: NotificationSettingsPublic = {
  channels: channelsOn,
  recipes: baseRecipes.map(recipe => ({ ...recipe, enabled: true })),
  deliveries: [
    {
      id: 'ndl_fail',
      recipeKind: 'reminder_before',
      channel: 'email',
      status: 'failed',
      error: 'Почта не настроена',
      recipientHint: 'an•••@mail.ru',
      preview: 'Напоминание: запись Стрижка 16.03.2026, 15:00. Ждём вас!',
      createdAt: '2026-03-15T11:00:00.000Z',
    },
    {
      id: 'ndl_ok2',
      recipeKind: 'request_prepay',
      channel: 'email',
      status: 'sent',
      error: null,
      recipientHint: 'an•••@mail.ru',
      preview: 'Здравствуйте! Внесите предоплату за запись Стрижка 16.03.2026, 15:00.',
      createdAt: '2026-03-14T18:00:00.000Z',
    },
  ],
}

/**
 * Статические состояния экрана уведомлений для скриншотов (PR D).
 * В production скрыто.
 */
export default async function DevAppNotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string }>
}) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { state } = await searchParams
  const mode = state ?? 'empty'

  let initial = emptyLog
  let defaultChannelsOpen = false
  let defaultEditKind: 'reminder_before' | null = null

  if (mode === 'channels') {
    initial = emptyLog
    defaultChannelsOpen = true
  } else if (mode === 'enabled') {
    initial = enabledRecipes
  } else if (mode === 'error') {
    initial = errorLog
  } else if (mode === 'edit') {
    initial = enabledRecipes
    defaultEditKind = 'reminder_before'
  }

  return (
    <main data-dev-notifications={mode} style={{ minHeight: '100vh', background: 'var(--sc-bg)' }}>
      <AppSettingsShell appId="app_dev_notify" appName={APP_NAME} section="notifications" showPayments>
        <AppNotificationSettings
          appId="app_dev_notify"
          initial={initial}
          defaultChannelsOpen={defaultChannelsOpen}
          defaultEditKind={defaultEditKind}
        />
      </AppSettingsShell>
      <span hidden>{hoursBeforePhrase(1)}|{hoursBeforePhrase(2)}|{hoursBeforePhrase(5)}</span>
    </main>
  )
}
