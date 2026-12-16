'use client'

import { useEffect, useState, useTransition } from 'react'
import {
  APP_PAYMENT_KEY_MODE_LABELS,
  APP_PAYMENT_WEBHOOK_EVENTS,
  type AppPaymentShopPublic,
} from '@tableapp/schema'
import {
  disconnectAppPaymentShopAction,
  saveAppPaymentShopAction,
  testAppPaymentShopAction,
} from '@/app/app-payment-actions'
import { IconCopy } from '@tabler/icons-react'
import {
  Badge,
  Button,
  Checkbox,
  EmptyState,
  formatRuDate,
  Modal,
  PageHeader,
  TextField,
  ToastProvider,
  Tooltip,
  useToast,
} from '@/components/ui'
import css from './app-payment-settings.module.css'

type CheckState =
  | { status: 'idle' }
  | { status: 'pending' }
  | { status: 'ok'; text: string }
  | { status: 'error'; text: string }

function connectedAtValue(iso: string | null): string {
  if (!iso) return '—'
  return formatRuDate(iso.slice(0, 10)) || '—'
}

function copyWebhookUrl(url: string, toast: { push: (message: string, tone?: 'ok' | 'bad') => void }) {
  if (!navigator.clipboard?.writeText) {
    toast.push('Не удалось скопировать адрес', 'bad')
    return
  }
  void navigator.clipboard.writeText(url).then(
    () => toast.push('Адрес скопирован', 'ok'),
    () => toast.push('Не удалось скопировать адрес', 'bad'),
  )
}

const WEBHOOK_PENDING = 'Адрес уведомлений появится после настройки домена'

/** Начало домена видно слева, хвост пути — справа; середина схлопывается многоточием. */
export function splitWebhookDisplay(url: string): { start: string; end: string } {
  try {
    const parsed = new URL(url)
    const path = `${parsed.pathname}${parsed.search}${parsed.hash}`
    const host = `${parsed.protocol}//${parsed.host}`
    const parts = path.split('/').filter(Boolean)
    const end = parts.length ? `/${parts.slice(-2).join('/')}` : ''
    const start = `${host}${path.slice(0, Math.max(0, path.length - end.length))}`
    return { start, end: end || path }
  } catch {
    const keep = Math.min(28, Math.max(12, Math.floor(url.length / 3)))
    return { start: url.slice(0, -keep), end: url.slice(-keep) }
  }
}

function WebhookFields({
  url,
  busy,
  showWarning,
}: {
  url: string | null
  busy: boolean
  showWarning: boolean
}) {
  const toast = useToast()
  if (!url) {
    return (
      <div className={css.webhookBox}>
        <p className={css.cardHint} role="status">{WEBHOOK_PENDING}</p>
      </div>
    )
  }
  const { start, end } = splitWebhookDisplay(url)
  return (
    <div className={css.webhookBox}>
      <p className={css.cardHint}>
        В личном кабинете ЮKassa укажите этот адрес HTTP-уведомлений
        и отметьте события ниже.
      </p>
      <div className={css.webhookField}>
        <code className={css.webhookText} title={url}>
          <span className={css.webhookStart}>{start}</span>
          <span className={css.webhookEnd}>{end}</span>
        </code>
        <Tooltip content="Скопировать">
          <button
            type="button"
            className={css.webhookCopy}
            aria-label="Скопировать"
            title="Скопировать"
            disabled={busy}
            onClick={() => copyWebhookUrl(url, toast)}
          >
            <IconCopy size={16} stroke={1.75} aria-hidden />
          </button>
        </Tooltip>
      </div>
      <ul className={css.events}>
        {APP_PAYMENT_WEBHOOK_EVENTS.map(event => (
          <li key={event}><code>{event}</code></li>
        ))}
      </ul>
      {showWarning ? (
        <p className={css.warn} role="status">
          Пока не было ни одного уведомления. Проверьте адрес и список событий в кабинете ЮKassa.
        </p>
      ) : null}
    </div>
  )
}

function AppPaymentSettingsBody({
  appId,
  appName,
  initial,
  denied = false,
  defaultFormOpen = false,
  defaultDisconnectOpen = false,
}: {
  appId: string
  appName: string
  initial: AppPaymentShopPublic | null
  denied?: boolean
  /** Только для скриншотов /dev — сразу открыть форму. */
  defaultFormOpen?: boolean
  /** Только для скриншотов /dev — сразу открыть подтверждение отключения. */
  defaultDisconnectOpen?: boolean
}) {
  const toast = useToast()
  const [shop, setShop] = useState(initial)
  const [formOpen, setFormOpen] = useState(false)
  const [disconnectOpen, setDisconnectOpen] = useState(false)
  const [shopId, setShopId] = useState('')
  const [secretKey, setSecretKey] = useState('')
  const [fiscalEnabled, setFiscalEnabled] = useState(false)
  const [check, setCheck] = useState<CheckState>({ status: 'idle' })
  const [pending, startTransition] = useTransition()
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (defaultFormOpen) setFormOpen(true)
  }, [defaultFormOpen])

  useEffect(() => {
    if (defaultDisconnectOpen) setDisconnectOpen(true)
  }, [defaultDisconnectOpen])

  if (denied || !shop) {
    return (
      <div className={css.panel}>
        <PageHeader title="Оплата" subtitle={appName} />
        <div className={css.denied}>
          <EmptyState
            title="Настройки недоступны"
            hint="Подключать магазин ЮKassa может только владелец пространства."
          />
        </div>
      </div>
    )
  }

  const openForm = () => {
    setShopId(shop.connected && shop.shopId ? shop.shopId : '')
    setSecretKey('')
    setFiscalEnabled(shop.fiscalEnabled)
    setCheck({ status: 'idle' })
    setFormOpen(true)
  }

  const closeForm = () => {
    if (check.status === 'pending' || busy || pending) return
    setFormOpen(false)
  }

  const draft = { shopId, secretKey, fiscalEnabled }
  const canTest = shopId.trim().length > 0 && secretKey.trim().length >= 8 && check.status !== 'pending'
  const canSave = canTest && !busy && !pending && shop.available

  const onTest = () => {
    setCheck({ status: 'pending' })
    void testAppPaymentShopAction(appId, draft).then(result => {
      if (result.ok) setCheck({ status: 'ok', text: 'Подключение проверено' })
      else setCheck({ status: 'error', text: result.error })
    })
  }

  const onSave = () => {
    setBusy(true)
    startTransition(() => {
      void saveAppPaymentShopAction(appId, draft).then(result => {
        setBusy(false)
        if (!result.ok) {
          setCheck({ status: 'error', text: result.error })
          toast.push(result.error, 'bad')
          return
        }
        setShop(result.shop)
        setFormOpen(false)
        toast.push('Магазин подключён', 'ok')
      })
    })
  }

  const onRecheck = () => {
    setBusy(true)
    void testAppPaymentShopAction(appId).then(result => {
      setBusy(false)
      if (result.ok) {
        toast.push('Подключение в порядке', 'ok')
        setShop(current => current ? { ...current, lastCheckOk: true, lastCheckAt: new Date().toISOString() } : current)
      } else {
        toast.push(result.error, 'bad')
        setShop(current => current ? { ...current, lastCheckOk: false, lastCheckAt: new Date().toISOString() } : current)
      }
    })
  }

  const onDisconnect = () => {
    setBusy(true)
    void disconnectAppPaymentShopAction(appId).then(result => {
      setBusy(false)
      setDisconnectOpen(false)
      if (!result.ok) {
        toast.push(result.error, 'bad')
        return
      }
      setShop({
        connected: false,
        shopId: null,
        secretSaved: false,
        keyMode: null,
        fiscalEnabled: false,
        lastCheckOk: null,
        lastCheckAt: null,
        connectedAt: null,
        lastWebhookAt: null,
        webhookUrl: shop.webhookUrl,
        available: shop.available,
        reason: shop.reason,
      })
      toast.push('Магазин отключён', 'ok')
    })
  }

  const keyModeLabel = shop.keyMode
    ? APP_PAYMENT_KEY_MODE_LABELS[shop.keyMode]
    : '—'

  return (
    <div className={css.panel}>
      <PageHeader
        title="Оплата"
        subtitle={`ЮKassa для приложения «${appName}». Деньги приходят на ваш магазин.`}
      />
      <div className={css.column}>
        {!shop.available ? (
          <section className={css.card}>
            <h2 className={css.cardTitle}>Пока недоступно</h2>
            <p className={css.cardHint}>{shop.reason ?? 'Приём оплаты в приложениях недоступен'}</p>
          </section>
        ) : null}

        <section className={css.card} aria-labelledby="pay-shop-title">
          <h2 id="pay-shop-title" className={css.cardTitle}>Магазин ЮKassa</h2>

          {!shop.connected ? (
            <div className={css.emptyWide}>
              <EmptyState
                title="Магазин ещё не подключён"
                hint="Укажите идентификатор магазина и секретный ключ из личного кабинета ЮKassa. Ключ хранится на сервере в зашифрованном виде."
                action={(
                  <Button variant="primary" disabled={!shop.available || busy} onClick={openForm}>
                    Подключить магазин
                  </Button>
                )}
              />
            </div>
          ) : (
            <>
              <div className={css.actions}>
                <Badge tone={shop.lastCheckOk === false ? 'bad' : 'ok'}>
                  {shop.lastCheckOk === false ? 'Нужна проверка' : 'Подключено'}
                </Badge>
              </div>
              <dl className={css.rows}>
                <div className={css.row}>
                  <dt className={css.rowDt}>Магазин</dt>
                  <dd className={css.rowDd}>{shop.shopId ?? '—'}</dd>
                </div>
                <div className={css.row}>
                  <dt className={css.rowDt}>Ключ</dt>
                  <dd className={css.rowDd}>Ключ сохранён</dd>
                </div>
                <div className={css.row}>
                  <dt className={css.rowDt}>Режим</dt>
                  <dd className={css.rowDd}>{keyModeLabel}</dd>
                </div>
                <div className={css.row}>
                  <dt className={css.rowDt}>Чеки 54-ФЗ</dt>
                  <dd className={css.rowDd}>{shop.fiscalEnabled ? 'Передаём' : 'Не передаём'}</dd>
                </div>
                <div className={css.row}>
                  <dt className={css.rowDt}>Подключено</dt>
                  <dd className={css.rowDd}>{connectedAtValue(shop.connectedAt)}</dd>
                </div>
              </dl>
              <div className={css.actions}>
                <Button variant="secondary" disabled={busy} onClick={onRecheck}>
                  Проверить подключение
                </Button>
                <Button variant="secondary" disabled={busy} onClick={openForm}>
                  Изменить
                </Button>
                <Button variant="danger-ghost" disabled={busy} onClick={() => setDisconnectOpen(true)}>
                  Отключить
                </Button>
              </div>
            </>
          )}
        </section>

        {shop.available && shop.connected ? (
          <section className={css.card} aria-labelledby="pay-webhook-title">
            <h2 id="pay-webhook-title" className={css.cardTitle}>Уведомления ЮKassa</h2>
            <WebhookFields
              url={shop.webhookUrl}
              busy={busy}
              showWarning={Boolean(shop.webhookUrl) && !shop.lastWebhookAt}
            />
          </section>
        ) : null}
      </div>

      <Modal
        title={shop.connected ? 'Изменить магазин' : 'Подключить магазин'}
        description="Секретный ключ не показывается после сохранения."
        open={formOpen}
        onClose={closeForm}
        sheet
        size="lg"
        footer={(
          <div className={css.actionsEnd}>
            <Button
              type="button"
              variant="primary"
              disabled={!canSave}
              loading={busy || pending}
              onClick={onSave}
            >
              {shop.connected ? 'Сохранить' : 'Подключить'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={!canTest}
              loading={check.status === 'pending'}
              onClick={onTest}
            >
              Проверить подключение
            </Button>
          </div>
        )}
      >
        <div className={css.form}>
          <TextField
            label="Идентификатор магазина"
            value={shopId}
            onChange={event => setShopId(event.target.value)}
            autoComplete="off"
            required
          />
          <TextField
            label="Секретный ключ"
            type="password"
            value={secretKey}
            onChange={event => setSecretKey(event.target.value)}
            autoComplete="off"
            required
            hint={shop.connected ? 'Введите ключ заново — сохранённый ключ не показывается.' : undefined}
          />
          <Checkbox
            align="start"
            checked={fiscalEnabled}
            onChecked={setFiscalEnabled}
            label="Передавать данные для чека 54-ФЗ (если фискализация включена в ЮKassa)"
            disabled={busy || pending}
          />
          <WebhookFields url={shop.webhookUrl} busy={busy || pending} showWarning={false} />
          {check.status === 'ok' ? <p className={css.check} data-tone="ok">{check.text}</p> : null}
          {check.status === 'error' ? <p className={css.check} data-tone="error" role="alert">{check.text}</p> : null}
        </div>
      </Modal>

      <Modal
        title="Отключить магазин?"
        description="Новые платежи станут недоступны, история сохранится."
        open={disconnectOpen}
        onClose={() => { if (!busy) setDisconnectOpen(false) }}
        sheet
        footer={(
          <div className={css.actionsEnd}>
            <Button
              type="button"
              variant="danger"
              disabled={busy}
              loading={busy}
              onClick={onDisconnect}
            >
              Отключить
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => setDisconnectOpen(false)}
            >
              Отмена
            </Button>
          </div>
        )}
      />
    </div>
  )
}

export function AppPaymentSettings(props: {
  appId: string
  appName: string
  initial: AppPaymentShopPublic | null
  denied?: boolean
  defaultFormOpen?: boolean
  defaultDisconnectOpen?: boolean
}) {
  return (
    <ToastProvider>
      <AppPaymentSettingsBody {...props} />
    </ToastProvider>
  )
}
