'use client'

import { useEffect, useMemo, useState, useTransition } from 'react'
import {
  AI_CUSTOM_MODEL_VALUE,
  AI_POPULAR_MODELS,
  AI_PROVIDER_KINDS,
  AI_PROVIDER_LABELS,
  type AiProviderKind,
  type AiSettingsView,
  type AiSource,
  usageRatio,
} from '@tableapp/schema'
import {
  deleteAiProviderAction,
  saveAiProviderAction,
  setAiSourceAction,
  testAiConnectionAction,
} from '@/app/ai-actions'
import {
  Badge,
  Button,
  Checkbox,
  EmptyState,
  formatRuDate,
  Modal,
  PageHeader,
  Select,
  Skeleton,
  TextField,
  ToastProvider,
  useToast,
  ruPlural,
} from '@/components/ui'
import css from './ai-model-settings.module.css'

type CheckState =
  | { status: 'idle' }
  | { status: 'pending' }
  | { status: 'ok'; text: string }
  | { status: 'error'; text: string }

function barTone(used: number, limit: number): 'ok' | 'warning' | 'reached' {
  const ratio = usageRatio(used, limit)
  if (ratio >= 1) return 'reached'
  if (ratio >= 0.8) return 'warning'
  return 'ok'
}

function fillPercent(used: number, limit: number): number {
  if (used <= 0) return 0
  const ratio = usageRatio(used, limit)
  if (ratio >= 1) return 100
  return Math.min(100, Math.max(ratio * 100, 2))
}

function resetLabel(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'в следующем месяце'
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Moscow',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
  return formatRuDate(parts) || 'в следующем месяце'
}

function countLabel(value: number, one: string, few: string, many: string): string {
  return `${value.toLocaleString('ru-RU')} ${ruPlural(value, one, few, many)}`
}

const KIND_OPTIONS = AI_PROVIDER_KINDS.map((kind) => ({
  value: kind,
  label: AI_PROVIDER_LABELS[kind],
}))

const emptyDraft = {
  kind: 'openai_compatible' as AiProviderKind,
  label: '',
  model: '',
  modelPick: '' as string,
  baseUrl: '',
  apiKey: '',
  riskAccepted: false,
}

function UsageMeter({
  label,
  used,
  limit,
  tone,
  note,
}: {
  label: string
  used: number
  limit: number
  tone: 'ok' | 'warning' | 'reached'
  note: string
}) {
  return (
    <div className={css.usageItem}>
      <div className={css.usageHead}>
        <p className={css.usageLabel}>{label}</p>
        <p className={css.usageNums}>
          {used.toLocaleString('ru-RU')}
          {' / '}
          {limit.toLocaleString('ru-RU')}
        </p>
      </div>
      <div className={css.bar} data-tone={tone} aria-hidden>
        <span className={css.barFill} style={{ width: `${fillPercent(used, limit)}%` }} />
      </div>
      <p className={css.usageNote} data-tone={tone}>{note}</p>
    </div>
  )
}

function AiModelSettingsBody({ initial }: { initial: AiSettingsView | null }) {
  const toast = useToast()
  const [settings, setSettings] = useState<AiSettingsView | null>(initial)
  const [error, setError] = useState<string | null>(null)
  const [draft, setDraft] = useState(emptyDraft)
  const [formOpen, setFormOpen] = useState(false)
  const [check, setCheck] = useState<CheckState>({ status: 'idle' })
  const [currentCheck, setCurrentCheck] = useState<CheckState>({ status: 'idle' })
  const [pending, startTransition] = useTransition()
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setSettings(initial)
  }, [initial])

  const popularOptions = useMemo(() => {
    if (draft.kind === 'openai_compatible') return null
    return AI_POPULAR_MODELS[draft.kind]
  }, [draft.kind])

  if (!settings) {
    return (
      <div className={css.root}>
        <PageHeader title="ИИ-модель" />
        <div className={css.skeletonStack} aria-busy="true" aria-label="Загрузка настроек">
          <Skeleton height={28} width="40%" />
          <Skeleton height={120} width="100%" />
          <Skeleton height={120} width="100%" />
        </div>
      </div>
    )
  }

  const activeCustom = settings.source === 'custom'
    ? settings.providers.find((p) => p.id === settings.activeProviderId) ?? null
    : null

  const reqTone = barTone(settings.usage.requestsUsed, settings.usage.requestsLimit)
  const tokTone = barTone(settings.usage.tokensUsed, settings.usage.tokensLimit)

  const apply = (next: AiSettingsView) => {
    setSettings(next)
    setError(null)
  }

  const run = (task: () => Promise<{ ok: true; settings: AiSettingsView } | { ok: false; error: string }>, okMsg?: string) => {
    setBusy(true)
    setError(null)
    startTransition(() => {
      void (async () => {
        try {
          const result = await task()
          if (!result.ok) {
            setError(result.error)
            toast.push(result.error, 'bad')
            return
          }
          apply(result.settings)
          if (okMsg) toast.push(okMsg, 'ok')
        } catch {
          const text = 'Не удалось сохранить настройки'
          setError(text)
          toast.push(text, 'bad')
        } finally {
          setBusy(false)
        }
      })()
    })
  }

  const switchSource = (source: AiSource, providerId?: string | null) => {
    run(() => setAiSourceAction(source, providerId), source === 'builtin'
      ? 'Включена встроенная модель GigaChat'
      : 'Включена своя модель')
  }

  const resolvedModel = () => {
    if (draft.kind === 'openai_compatible') return draft.model.trim()
    if (draft.modelPick === AI_CUSTOM_MODEL_VALUE) return draft.model.trim()
    return draft.modelPick.trim()
  }

  const onSave = () => {
    if (!draft.riskAccepted) {
      setError('Подтвердите, что понимаете риск передачи данных стороннему провайдеру')
      return
    }
    const model = resolvedModel()
    run(async () => {
      const result = await saveAiProviderAction({
        kind: draft.kind,
        label: draft.label.trim() || AI_PROVIDER_LABELS[draft.kind],
        model,
        baseUrl: draft.kind === 'openai_compatible' ? draft.baseUrl.trim() : '',
        apiKey: draft.apiKey,
        riskAccepted: true as const,
      })
      if (result.ok) {
        setDraft(emptyDraft)
        setFormOpen(false)
        setCheck({ status: 'idle' })
      }
      return result
    }, 'Модель подключена')
  }

  const onTestDraft = () => {
    setCheck({ status: 'pending' })
    void (async () => {
      const result = await testAiConnectionAction({
        type: 'draft',
        kind: draft.kind,
        model: resolvedModel(),
        baseUrl: draft.kind === 'openai_compatible' ? draft.baseUrl.trim() : null,
        apiKey: draft.apiKey,
      })
      if (result.ok) {
        setCheck({ status: 'ok', text: `Ключ принят · ${result.model}` })
      } else {
        setCheck({ status: 'error', text: result.error })
      }
    })()
  }

  const onTestCurrent = () => {
    setCurrentCheck({ status: 'pending' })
    void (async () => {
      const result = activeCustom
        ? await testAiConnectionAction({ type: 'provider', providerId: activeCustom.id })
        : await testAiConnectionAction({ type: 'builtin' })
      if (result.ok) {
        setCurrentCheck({ status: 'ok', text: `Ответ получен · ${result.model}` })
      } else {
        setCurrentCheck({ status: 'error', text: result.error })
      }
    })()
  }

  const needsBaseUrl = draft.kind === 'openai_compatible'
  const modelReady = resolvedModel().length > 0
  const canTestDraft =
    settings.secretsReady
    && draft.apiKey.length >= 8
    && modelReady
    && (!needsBaseUrl || draft.baseUrl.trim().length > 0)
    && !busy
  const canSubmit =
    canTestDraft
    && draft.riskAccepted

  const openForm = () => {
    setDraft(emptyDraft)
    setCheck({ status: 'idle' })
    setFormOpen(true)
  }

  const closeForm = () => {
    setFormOpen(false)
    setCheck({ status: 'idle' })
  }

  const builtinNote = !activeCustom
    ? (settings.builtin.available
      ? settings.builtin.reason
      : settings.builtin.reason)
    : null

  return (
    <div className={css.root}>
      <PageHeader title="ИИ-модель" />

      <div className={css.column}>
        {error ? <p className={css.banner} data-tone="error" role="alert">{error}</p> : null}
        {settings.secretsHint ? (
          <p className={css.banner} role="status">{settings.secretsHint}</p>
        ) : null}

        <section className={css.card} aria-labelledby="ai-current-title">
          <div className={css.cardHeader}>
            <div className={css.cardHeaderMain}>
              <h2 id="ai-current-title" className={css.cardTitle}>Текущая модель</h2>
              <div className={css.modelRow}>
                <p className={css.modelName}>
                  {activeCustom ? activeCustom.label : 'GigaChat'}
                </p>
                <Badge tone={activeCustom ? 'neutral' : 'info'}>
                  {activeCustom ? 'Своя модель' : 'Встроенная'}
                </Badge>
              </div>
              <p className={css.modelMeta}>
                {activeCustom
                  ? `${AI_PROVIDER_LABELS[activeCustom.kind]} · ${activeCustom.model} · ключ ${activeCustom.apiKeyMasked}`
                  : 'Встроенная модель Scatta · лимит по тарифу'}
              </p>
              {builtinNote ? (
                <p className={css.modeNote} data-tone={!settings.builtin.available ? 'error' : undefined} role="status">
                  {builtinNote}
                </p>
              ) : null}
            </div>
            <Button
              variant="ghost"
              size="sm"
              disabled={busy || (!activeCustom && !settings.builtin.available)}
              loading={currentCheck.status === 'pending'}
              onClick={onTestCurrent}
            >
              Проверить
            </Button>
          </div>

          {currentCheck.status === 'ok' || currentCheck.status === 'error' ? (
            <p
              className={css.checkStatus}
              data-tone={currentCheck.status === 'ok' ? 'ok' : 'error'}
              role="status"
            >
              {currentCheck.text}
            </p>
          ) : null}

          {activeCustom ? (
            <div className={css.actions}>
              <Button variant="secondary" disabled={busy} onClick={() => switchSource('builtin')}>
                Вернуться на GigaChat
              </Button>
              <p className={css.cardHint}>Лимит встроенной модели сейчас не применяется.</p>
            </div>
          ) : (
            <>
              <p className={css.cardHint}>
                Лимит обновляется {resetLabel(settings.usage.resetsAt)}. Своя модель лимит не расходует.
              </p>
              <div className={css.usageGrid}>
                <UsageMeter
                  label="Запросы"
                  used={settings.usage.requestsUsed}
                  limit={settings.usage.requestsLimit}
                  tone={reqTone}
                  note={reqTone === 'reached'
                    ? 'Лимит запросов исчерпан'
                    : `Осталось ${countLabel(
                        Math.max(0, settings.usage.requestsLimit - settings.usage.requestsUsed),
                        'запрос',
                        'запроса',
                        'запросов',
                      )}`}
                />
                <UsageMeter
                  label="Токены"
                  used={settings.usage.tokensUsed}
                  limit={settings.usage.tokensLimit}
                  tone={tokTone}
                  note={tokTone === 'reached'
                    ? 'Лимит токенов исчерпан'
                    : `Осталось ${(Math.max(0, settings.usage.tokensLimit - settings.usage.tokensUsed)).toLocaleString('ru-RU')}`}
                />
              </div>
            </>
          )}
        </section>

        <section className={css.card} aria-labelledby="ai-own-title">
          <div className={css.cardHeaderMain}>
            <h2 id="ai-own-title" className={css.cardTitle}>Своя модель</h2>
            <p className={css.cardHint}>
              OpenAI-совместимый API, Anthropic или Google Gemini. Ключ хранится на сервере
              в зашифрованном виде и в браузер целиком не возвращается.
            </p>
          </div>

          {settings.providers.length === 0 ? (
            <EmptyState
              title="Своя модель ещё не подключена"
              hint="Подключите провайдера — после проверки можно сделать его основным вместо GigaChat."
              action={(
                <Button
                  variant="primary"
                  disabled={!settings.secretsReady || busy}
                  onClick={openForm}
                >
                  Подключить свою модель
                </Button>
              )}
            />
          ) : (
            <>
              <div className={css.providerList}>
                {settings.providers.map((provider) => {
                  const isActive = settings.activeProviderId === provider.id && settings.source === 'custom'
                  return (
                    <div key={provider.id} className={css.providerItem}>
                      <div className={css.providerTop}>
                        <p className={css.providerName}>{provider.label}</p>
                        {isActive ? <Badge tone="ok">Активна</Badge> : null}
                      </div>
                      <p className={css.providerMeta}>
                        {AI_PROVIDER_LABELS[provider.kind]} · {provider.model} · {provider.apiKeyMasked}
                      </p>
                      <div className={css.actions}>
                        {!isActive ? (
                          <Button
                            variant="secondary"
                            disabled={busy}
                            onClick={() => switchSource('custom', provider.id)}
                          >
                            Сделать основной
                          </Button>
                        ) : null}
                        <Button
                          variant="ghost"
                          disabled={busy}
                          onClick={() => {
                            run(() => deleteAiProviderAction(provider.id), 'Модель удалена')
                          }}
                        >
                          Удалить
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </div>
              <div className={css.actions}>
                <Button
                  variant="secondary"
                  disabled={!settings.secretsReady || busy}
                  onClick={openForm}
                >
                  Добавить ещё
                </Button>
              </div>
            </>
          )}
        </section>
      </div>

      <Modal
        title="Подключить свою модель"
        description="Данные запросов будут уходить выбранному провайдеру."
        open={formOpen}
        onClose={closeForm}
        sheet
        size="lg"
        footer={(
          <div className={css.actionsEnd}>
            <Button
              type="button"
              variant="secondary"
              disabled={!canTestDraft}
              loading={check.status === 'pending'}
              onClick={onTestDraft}
            >
              Проверить ключ
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={!canSubmit}
              loading={busy || pending}
              onClick={onSave}
            >
              Подключить и сделать основной
            </Button>
          </div>
        )}
      >
        <form
          className={css.form}
          onSubmit={(event) => {
            event.preventDefault()
            onSave()
          }}
        >
          <Select
            label="Провайдер"
            value={draft.kind}
            options={KIND_OPTIONS}
            disabled={busy || !settings.secretsReady}
            onValue={(value) => {
              const kind = value as AiProviderKind
              const first = kind === 'openai_compatible' ? '' : (AI_POPULAR_MODELS[kind][0]?.value ?? '')
              setDraft((prev) => ({
                ...prev,
                kind,
                model: '',
                modelPick: first === AI_CUSTOM_MODEL_VALUE ? AI_CUSTOM_MODEL_VALUE : first,
                baseUrl: '',
              }))
              setCheck({ status: 'idle' })
            }}
          />
          <TextField
            label="Название"
            hint="Как модель будет называться в кабинете"
            value={draft.label}
            disabled={busy || !settings.secretsReady}
            maxLength={80}
            placeholder={AI_PROVIDER_LABELS[draft.kind]}
            onChange={(event) => setDraft((prev) => ({ ...prev, label: event.target.value }))}
          />
          {needsBaseUrl ? (
            <TextField
              label="Базовый URL"
              hint="Например https://api.openai.com или https://api.deepseek.com"
              value={draft.baseUrl}
              disabled={busy || !settings.secretsReady}
              maxLength={500}
              inputMode="url"
              autoComplete="off"
              onChange={(event) => setDraft((prev) => ({ ...prev, baseUrl: event.target.value }))}
            />
          ) : null}
          {popularOptions ? (
            <>
              <Select
                label="Модель"
                value={draft.modelPick || popularOptions[0]!.value}
                options={popularOptions}
                disabled={busy || !settings.secretsReady}
                onValue={(value) => {
                  setDraft((prev) => ({
                    ...prev,
                    modelPick: value,
                    model: value === AI_CUSTOM_MODEL_VALUE ? prev.model : '',
                  }))
                }}
              />
              {draft.modelPick === AI_CUSTOM_MODEL_VALUE ? (
                <TextField
                  label="Своё имя модели"
                  value={draft.model}
                  disabled={busy || !settings.secretsReady}
                  maxLength={120}
                  autoComplete="off"
                  onChange={(event) => setDraft((prev) => ({ ...prev, model: event.target.value }))}
                />
              ) : null}
            </>
          ) : (
            <TextField
              label="Имя модели"
              hint="Как в кабинете провайдера: gpt-4o-mini, deepseek-chat…"
              value={draft.model}
              disabled={busy || !settings.secretsReady}
              maxLength={120}
              autoComplete="off"
              onChange={(event) => setDraft((prev) => ({ ...prev, model: event.target.value }))}
            />
          )}
          <TextField
            label="Ключ API"
            type="password"
            autoComplete="new-password"
            value={draft.apiKey}
            disabled={busy || !settings.secretsReady}
            maxLength={500}
            onChange={(event) => setDraft((prev) => ({ ...prev, apiKey: event.target.value }))}
          />

          <div className={css.warning}>
            <p className={css.warningTitle}>Передача данных третьей стороне</p>
            <p className={css.warningBody}>
              Данные вашего бизнеса (тексты запросов, описания таблиц и приложений) будут
              отправляться выбранному провайдеру. Провайдер может находиться за пределами
              Российской Федерации. Вы подключаете его на свой риск и несёте ответственность
              за соблюдение 152-ФЗ и договоров с клиентами.
            </p>
            <Checkbox
              align="start"
              label="Понимаю риск и подтверждаю передачу данных выбранному провайдеру"
              checked={draft.riskAccepted}
              disabled={busy || !settings.secretsReady}
              onChecked={(checked) => setDraft((prev) => ({ ...prev, riskAccepted: checked }))}
            />
          </div>

          {check.status === 'ok' || check.status === 'error' ? (
            <p
              className={css.checkStatus}
              data-tone={check.status === 'ok' ? 'ok' : 'error'}
              role="status"
            >
              {check.text}
            </p>
          ) : null}
        </form>
      </Modal>
    </div>
  )
}

export function AiModelSettings({
  initial,
  denied = false,
}: {
  initial: AiSettingsView | null
  denied?: boolean
}) {
  if (denied) {
    return (
      <div className={css.root}>
        <PageHeader title="ИИ-модель" />
        <div className={css.denied}>
          <EmptyState
            title="Раздел только для владельца"
            hint="Настраивать модель ИИ может владелец пространства. Обратитесь к нему, если нужна своя модель или другой лимит."
          />
        </div>
      </div>
    )
  }

  return (
    <ToastProvider>
      <AiModelSettingsBody initial={initial} />
    </ToastProvider>
  )
}
