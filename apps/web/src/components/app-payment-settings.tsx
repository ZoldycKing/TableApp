'use client'

import { useEffect, useState, useTransition } from 'react'
import type { AppPaymentShopPublic } from '@tableapp/schema'
import {
  disconnectAppPaymentShopAction,
  saveAppPaymentShopAction,
  testAppPaymentShopAction,
} from '@/app/app-payment-actions'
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
  useToast,
} from '@/components/ui'
import css from './app-payment-settings.module.css'

type CheckState =
  | { status: 'idle' }
  | { status: 'pending' }
  | { status: 'ok'; text: string }
  | { status: 'error'; text: string }

function connectedAtLabel(iso: string | null): string {
  if (!iso) return ''
  const day = formatRuDate(iso.slice(0, 10))
  return day ? `Подключено ${day}` : ''
}

function AppPaymentSettingsBody({
  appId,
  appName,
  initial,
  denied = false,
  defaultFormOpen = false,
}: {
  appId: string
  appName: string
  initial: AppPaymentShopPublic | null
  denied?: boolean
  /** Только для скриншотов /dev — сразу открыть форму. */
  defaultFormOpen?: boolean
}) {
  const toast = useToast()
  const [shop, setShop] = useState(initial)
  const [formOpen, setFormOpen] = useState(false)
  const [shopId, setShopId] = useState('')
  const [secretKey, setSecretKey] = useState('')
  const [fiscalEnabled, setFiscalEnabled] = useState(false)
  const [check, setCheck] = useState<CheckState>({ status: 'idle' })
  const [pending, startTransition] = useTransition()
  const [busy, setBusy] = useState(false)

  // Modal через portal — открываем после гидрации, чтобы SSR/client совпали.
  useEffect(() => {
    if (defaultFormOpen) setFormOpen(true)
  }, [defaultFormOpen])

  if (denied || !shop) {
    return (
      <div className={css.root}>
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
    setShopId('')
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
      if (!result.ok) {
        toast.push(result.error, 'bad')
        return
      }
      setShop({
        connected: false,
        shopIdMasked: null,
        secretMasked: null,
        fiscalEnabled: false,
        lastCheckOk: null,
        lastCheckAt: null,
        connectedAt: null,
        available: shop.available,
        reason: shop.reason,
      })
      toast.push('Магазин отключён', 'ok')
    })
  }

  return (
    <div className={css.root}>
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
          <p className={css.cardHint}>
            Укажите идентификатор магазина и секретный ключ из личного кабинета ЮKassa.
            Ключ хранится на сервере в зашифрованном виде.
          </p>

          {!shop.connected ? (
            <EmptyState
              title="Магазин ещё не подключён"
              hint="После проверки подключения можно принимать оплату по записям в приложении."
              action={(
                <Button variant="primary" disabled={!shop.available || busy} onClick={openForm}>
                  Подключить магазин
                </Button>
              )}
            />
          ) : (
            <>
              <div className={css.actions}>
                <Badge tone={shop.lastCheckOk === false ? 'bad' : 'ok'}>
                  {shop.lastCheckOk === false ? 'Нужна проверка' : 'Подключено'}
                </Badge>
              </div>
              <p className={css.meta}>
                Магазин {shop.shopIdMasked} · ключ {shop.secretMasked}
                {shop.fiscalEnabled ? ' · чеки 54-ФЗ' : ''}
              </p>
              {shop.connectedAt ? <p className={css.meta}>{connectedAtLabel(shop.connectedAt)}</p> : null}
              <div className={css.actions}>
                <Button variant="secondary" disabled={busy} onClick={onRecheck}>
                  Проверить подключение
                </Button>
                <Button variant="secondary" disabled={busy} onClick={openForm}>
                  Изменить
                </Button>
                <Button variant="ghost" disabled={busy} onClick={onDisconnect}>
                  Отключить
                </Button>
              </div>
            </>
          )}
        </section>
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
              variant="secondary"
              disabled={!canTest}
              loading={check.status === 'pending'}
              onClick={onTest}
            >
              Проверить подключение
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={!canSave}
              loading={busy || pending}
              onClick={onSave}
            >
              {shop.connected ? 'Сохранить' : 'Подключить'}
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
          />
          <Checkbox
            align="start"
            checked={fiscalEnabled}
            onChecked={setFiscalEnabled}
            label="Передавать данные для чека 54-ФЗ (если фискализация включена в ЮKassa)"
            disabled={busy || pending}
          />
          {check.status === 'ok' ? <p className={css.check} data-tone="ok">{check.text}</p> : null}
          {check.status === 'error' ? <p className={css.check} data-tone="error" role="alert">{check.text}</p> : null}
        </div>
      </Modal>
    </div>
  )
}

export function AppPaymentSettings(props: {
  appId: string
  appName: string
  initial: AppPaymentShopPublic | null
  denied?: boolean
  defaultFormOpen?: boolean
}) {
  return (
    <ToastProvider>
      <AppPaymentSettingsBody {...props} />
    </ToastProvider>
  )
}
