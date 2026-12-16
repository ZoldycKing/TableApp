'use client'

import { useEffect, useState, useTransition } from 'react'
import {
  AI_PROVIDER_KINDS,
  AI_PROVIDER_LABELS,
  type AiProviderKind,
  type AiSettingsView,
  type AiSource,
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
  PageHeader,
  Select,
  Skeleton,
  TextField,
  ToastProvider,
  useToast,
  ruPlural,
} from '@/components/ui'
import { usageRatio } from '@tableapp/schema'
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
  baseUrl: '',
  apiKey: '',
  riskAccepted: false,
}

function AiModelSettingsBody({ initial }: { initial: AiSettingsView | null }) {
  const toast = useToast()
  const [settings, setSettings] = useState<AiSettingsView | null>(initial)
  const [error, setError] = useState<string | null>(null)
  const [draft, setDraft] = useState(emptyDraft)
  const [check, setCheck] = useState<CheckState>({ status: 'idle' })
  const [pending, startTransition] = useTransition()
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setSettings(initial)
  }, [initial])

  if (!settings) {
    return (
      <div className={css.root}>
        <PageHeader title="ИИ-модель" />
        <div className={css.skeletonStack} aria-busy="true" aria-label="Загрузка настроек">
          <Skeleton height={28} width="40%" />
          <Skeleton height={14} width="70%" />
          <Skeleton height={6} width="100%" />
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

  const onSave = () => {
    if (!draft.riskAccepted) {
      setError('Подтвердите, что понимаете риск передачи данных стороннему провайдеру')
      return
    }
    run(async () => {
      const result = await saveAiProviderAction({
        kind: draft.kind,
        label: draft.label.trim() || AI_PROVIDER_LABELS[draft.kind],
        model: draft.model.trim(),
        baseUrl: draft.baseUrl.trim(),
        apiKey: draft.apiKey,
        riskAccepted: true as const,
      })
      if (result.ok) setDraft(emptyDraft)
      return result
    }, 'Модель подключена')
  }

  const onTestDraft = () => {
    setCheck({ status: 'pending' })
    void (async () => {
      const result = await testAiConnectionAction({
        type: 'draft',
        kind: draft.kind,
        model: draft.model.trim(),
        baseUrl: draft.baseUrl.trim(),
        apiKey: draft.apiKey,
      })
      if (result.ok) {
        setCheck({ status: 'ok', text: `Подключение работает · ${result.model}` })
      } else {
        setCheck({ status: 'error', text: result.error })
      }
    })()
  }

  const onTestBuiltin = () => {
    setCheck({ status: 'pending' })
    void (async () => {
      const result = await testAiConnectionAction({ type: 'builtin' })
      if (result.ok) {
        setCheck({ status: 'ok', text: `Ответ получен · ${result.model}` })
      } else {
        setCheck({ status: 'error', text: result.error })
      }
    })()
  }

  const onTestProvider = (providerId: string) => {
    setCheck({ status: 'pending' })
    void (async () => {
      const result = await testAiConnectionAction({ type: 'provider', providerId })
      if (result.ok) {
        setCheck({ status: 'ok', text: `Подключение работает · ${result.model}` })
      } else {
        setCheck({ status: 'error', text: result.error })
      }
    })()
  }

  const needsBaseUrl = draft.kind === 'openai_compatible'
  const canSubmit =
    draft.model.trim().length > 0
    && draft.apiKey.length >= 8
    && draft.riskAccepted
    && (!needsBaseUrl || draft.baseUrl.trim().length > 0)
    && settings.secretsReady
    && !busy

  return (
    <div className={css.root}>
      <PageHeader title="ИИ-модель" />

      {error ? <p className={css.banner} data-tone="error" role="alert">{error}</p> : null}
      {settings.secretsHint ? (
        <p className={css.banner} role="status">{settings.secretsHint}</p>
      ) : null}
      {!settings.builtin.available && settings.builtin.reason ? (
        <p className={css.banner} data-tone="error" role="status">{settings.builtin.reason}</p>
      ) : null}
      {settings.builtin.available && settings.builtin.reason ? (
        <p className={css.banner} role="status">{settings.builtin.reason}</p>
      ) : null}

      <section className={css.section} aria-labelledby="ai-current-title">
        <h2 id="ai-current-title" className={css.sectionTitle}>Текущая модель</h2>
        <div className={css.modelCard}>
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
              : `${settings.builtin.modelName} · лимит по тарифу`}
          </p>
          <div className={css.actions}>
            {activeCustom ? (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => switchSource('builtin')}
              >
                Вернуться на GigaChat
              </Button>
            ) : (
              <Button
                variant="secondary"
                disabled={busy || !settings.builtin.available}
                loading={check.status === 'pending'}
                onClick={onTestBuiltin}
              >
                Проверить подключение
              </Button>
            )}
          </div>
          {check.status !== 'idle' && !activeCustom ? (
            <p
              className={css.checkStatus}
              data-tone={check.status === 'ok' ? 'ok' : check.status === 'error' ? 'error' : undefined}
              role="status"
            >
              {check.status === 'pending' ? 'Проверяем…' : check.text}
            </p>
          ) : null}
        </div>
      </section>

      {settings.builtinLimitApplies ? (
        <section className={css.section} aria-labelledby="ai-usage-title">
          <h2 id="ai-usage-title" className={css.sectionTitle}>Расход встроенной модели</h2>
          <p className={css.sectionHint}>
            Лимит обновляется {resetLabel(settings.usage.resetsAt)}. Своя модель лимит не расходует.
          </p>
          <div className={css.usageBlock}>
            <div className={css.usageHead}>
              <p className={css.usageLabel}>Запросы</p>
              <p className={css.usageNums}>
                {settings.usage.requestsUsed.toLocaleString('ru-RU')}
                {' / '}
                {settings.usage.requestsLimit.toLocaleString('ru-RU')}
              </p>
            </div>
            <div className={css.bar} data-tone={reqTone} aria-hidden>
              <span
                className={css.barFill}
                style={{ width: `${fillPercent(settings.usage.requestsUsed, settings.usage.requestsLimit)}%` }}
              />
            </div>
            <p className={css.usageNote} data-tone={reqTone}>
              {reqTone === 'reached'
                ? 'Лимит запросов исчерпан. Подключите свою модель или дождитесь обновления.'
                : `Осталось ${countLabel(
                    Math.max(0, settings.usage.requestsLimit - settings.usage.requestsUsed),
                    'запрос',
                    'запроса',
                    'запросов',
                  )}.`}
            </p>

            <div className={css.usageHead}>
              <p className={css.usageLabel}>Токены</p>
              <p className={css.usageNums}>
                {settings.usage.tokensUsed.toLocaleString('ru-RU')}
                {' / '}
                {settings.usage.tokensLimit.toLocaleString('ru-RU')}
              </p>
            </div>
            <div className={css.bar} data-tone={tokTone} aria-hidden>
              <span
                className={css.barFill}
                style={{ width: `${fillPercent(settings.usage.tokensUsed, settings.usage.tokensLimit)}%` }}
              />
            </div>
            <p className={css.usageNote} data-tone={tokTone}>
              {tokTone === 'reached'
                ? 'Лимит токенов исчерпан. Подключите свою модель или дождитесь обновления.'
                : `Осталось ${settings.usage.tokensLimit - settings.usage.tokensUsed > 0
                    ? (settings.usage.tokensLimit - settings.usage.tokensUsed).toLocaleString('ru-RU')
                    : '0'} токенов.`}
            </p>
          </div>
        </section>
      ) : (
        <section className={css.section}>
          <p className={css.sectionHint}>
            Сейчас работает ваша модель — лимит встроенного GigaChat не применяется.
          </p>
        </section>
      )}

      <section className={css.section} aria-labelledby="ai-own-title">
        <h2 id="ai-own-title" className={css.sectionTitle}>Своя модель</h2>
        <p className={css.sectionHint}>
          OpenAI-совместимый API (OpenAI, DeepSeek, OpenRouter, локальный шлюз), Anthropic или Google Gemini.
          Ключ хранится на сервере в зашифрованном виде и в браузер целиком не возвращается.
        </p>

        {settings.providers.length === 0 ? (
          <EmptyState
            title="Своя модель ещё не подключена"
            hint="Добавьте провайдера ниже — после проверки можно сделать его основным."
          />
        ) : (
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
                      variant="secondary"
                      disabled={busy}
                      loading={check.status === 'pending'}
                      onClick={() => onTestProvider(provider.id)}
                    >
                      Проверить подключение
                    </Button>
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
        )}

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
              setDraft((prev) => ({ ...prev, kind: value as AiProviderKind }))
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
          <TextField
            label="Имя модели"
            hint="Как в кабинете провайдера: gpt-4o-mini, deepseek-chat, claude-sonnet-4-5…"
            value={draft.model}
            disabled={busy || !settings.secretsReady}
            maxLength={120}
            autoComplete="off"
            onChange={(event) => setDraft((prev) => ({ ...prev, model: event.target.value }))}
          />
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
              label="Понимаю риск и подтверждаю передачу данных выбранному провайдеру"
              checked={draft.riskAccepted}
              disabled={busy || !settings.secretsReady}
              onChecked={(checked) => setDraft((prev) => ({ ...prev, riskAccepted: checked }))}
            />
          </div>

          <div className={css.checkRow}>
            <Button
              type="button"
              variant="secondary"
              disabled={busy || !settings.secretsReady || draft.apiKey.length < 8 || !draft.model.trim() || (needsBaseUrl && !draft.baseUrl.trim())}
              loading={check.status === 'pending'}
              onClick={onTestDraft}
            >
              Проверить подключение
            </Button>
            {check.status !== 'idle' ? (
              <p
                className={css.checkStatus}
                data-tone={check.status === 'ok' ? 'ok' : check.status === 'error' ? 'error' : undefined}
                role="status"
              >
                {check.status === 'pending' ? 'Проверяем…' : check.text}
              </p>
            ) : null}
          </div>

          <div className={css.actions}>
            <Button type="submit" variant="primary" disabled={!canSubmit} loading={busy || pending}>
              Подключить и сделать основной
            </Button>
          </div>
        </form>
      </section>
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
