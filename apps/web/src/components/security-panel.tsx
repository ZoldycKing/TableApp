'use client'

import { useState, useTransition } from 'react'
import {
  disableTotpAction,
  enableTotpAction,
  revokeOtherSessionsAction,
  startTotpSetupAction,
  type TotpSetup,
} from '@/app/security-actions'
import {
  Badge,
  Button,
  EmptyState,
  formatRuDate,
  formatRuTime,
  Modal,
  PageHeader,
  TextField,
  ToastProvider,
  useToast,
} from '@/components/ui'
import { ShellIcon } from './shell/icons'
import css from './apps-workspace.module.css'

export type DeviceRow = {
  id: string
  userAgent: string | null
  ip: string | null
  createdAt: string
  kind: 'member' | 'staff'
}

export type LogRow = {
  id: string
  kind: string
  circuit: string
  ip: string | null
  createdAt: string
}

/** Человеческие названия событий: журнал читают не разработчики. */
const EVENT_LABELS: Record<string, string> = {
  code_sent: 'Отправлен код для входа',
  code_failed: 'Неверный код из письма',
  signed_in: 'Вход выполнен',
  signed_out: 'Выход',
  revoked: 'Завершены сеансы на других устройствах',
  totp_on: 'Включён второй фактор',
  totp_off: 'Выключен второй фактор',
  totp_failed: 'Неверный код второго фактора',
  totp_settings_failed: 'Неверный код при настройке второго фактора',
  recovery_used: 'Использован резервный код',
}

/** Браузер · ОС; если не разобрали — нейтральное «Устройство». */
export function deviceName(agent: string | null): string {
  if (!agent) return 'Устройство'
  const browser =
    /YaBrowser/.test(agent) ? 'Яндекс Браузер'
    : /Edg\//.test(agent) ? 'Edge'
    : /Firefox/.test(agent) ? 'Firefox'
    : /Chrome/.test(agent) ? 'Chrome'
    : /Safari/.test(agent) ? 'Safari'
    : null
  const system =
    /Android/.test(agent) ? 'Android'
    : /iPhone|iPad/.test(agent) ? 'iOS'
    : /Mac OS|Macintosh/.test(agent) ? 'macOS'
    : /Windows/.test(agent) ? 'Windows'
    : /Linux/.test(agent) ? 'Linux'
    : null
  if (browser && system) return `${browser} · ${system}`
  if (browser) return browser
  if (system) return system
  return 'Устройство'
}

function stamped(iso: string) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const day = formatRuDate(
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`,
  )
  const clock = formatRuTime(
    `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`,
  )
  return day && clock ? `${day}, ${clock}` : day || clock
}

function deviceMeta(device: DeviceRow): string {
  const parts: string[] = []
  if (device.kind === 'staff') parts.push('Вход в приложения')
  if (device.ip) parts.push(device.ip)
  const when = stamped(device.createdAt)
  if (when) parts.push(`активен с ${when}`)
  return parts.join(' · ')
}

function SecurityPanelBody({
  currentSessionId,
  totpEnabled,
  recoveryLeft,
  devices,
  staffDevices,
  log,
}: {
  currentSessionId: string | null
  totpEnabled: boolean
  recoveryLeft: number
  devices: DeviceRow[]
  staffDevices: DeviceRow[]
  log: LogRow[]
}) {
  const toast = useToast()
  const [pending, startTransition] = useTransition()
  const [setup, setSetup] = useState<TotpSetup | null>(null)
  const [code, setCode] = useState('')
  const [recovery, setRecovery] = useState<string[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirmRevoke, setConfirmRevoke] = useState(false)

  const all = [...devices, ...staffDevices]
  const canRevokeOthers = all.length > 1

  return (
    <main className={css.root}>
      <PageHeader title="Безопасность" />

      <section className={css.teamSection} aria-labelledby="security-devices">
        <header className={css.securitySectionHead}>
          <div className={css.securitySectionCopy}>
            <h2 id="security-devices" className={css.teamTitle}>Устройства</h2>
            <p className={css.teamMeta}>Где сейчас открыт вход.</p>
          </div>
        </header>

        {all.length === 0 ? (
          <div className={css.securityEmptyCard}>
            <EmptyState
              icon={<ShellIcon name="shield" className="size-[18px]" />}
              title="Нет активных сеансов"
              hint="Здесь появятся устройства, с которых вы вошли."
            />
          </div>
        ) : (
          <div className={css.securityCard}>
            <ul className={css.securityList} aria-label="Устройства">
              {all.map(device => (
                <li key={device.id} className={css.securityListRow}>
                  <div className={css.memberBody}>
                    <div className={css.panelTop}>
                      <p className={css.panelName}>{deviceName(device.userAgent)}</p>
                      {device.id === currentSessionId ? <Badge tone="info">это устройство</Badge> : null}
                    </div>
                    <p className={css.memberEmail}>{deviceMeta(device)}</p>
                  </div>
                </li>
              ))}
            </ul>
            {canRevokeOthers ? (
              <button
                type="button"
                className={css.securityDangerLink}
                disabled={pending}
                onClick={() => setConfirmRevoke(true)}
              >
                Выйти на других устройствах
              </button>
            ) : null}
          </div>
        )}
      </section>

      <section className={css.teamSection} aria-labelledby="security-totp">
        <header className={css.securitySectionHead}>
          <div className={css.securitySectionCopy}>
            <h2 id="security-totp" className={css.teamTitle}>Второй фактор</h2>
            <p className={css.teamMeta}>Код из приложения-аутентификатора при входе в пространство.</p>
          </div>
        </header>

        {recovery ? (
          <div className={css.securityCard} role="status">
            <p className={css.teamTitle}>Резервные коды</p>
            <p className={css.teamFoot}>
              Показываются один раз. Сохраните их: каждый срабатывает однократно,
              если телефон потерян.
            </p>
            <ul className={css.securityRecovery}>
              {recovery.map(item => (
                <li key={item} className={css.securityRecoveryCode}>{item}</li>
              ))}
            </ul>
            <Button type="button" variant="secondary" size="sm" onClick={() => setRecovery(null)}>
              Я сохранил коды
            </Button>
          </div>
        ) : setup ? (
          <div className={css.securityCard}>
            <p className={css.hint}>
              Отсканируйте код в приложении-аутентификаторе и введите шесть цифр.
            </p>
            <img src={setup.qr} alt="QR-код для приложения-аутентификатора" className={css.securityQr} />
            <p className={css.securitySecret}>Или введите ключ вручную: {setup.secret}</p>
            <div className={css.securityTotpRow}>
              <TextField
                label="Код подтверждения"
                labelHidden
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                value={code}
                onChange={event => setCode(event.target.value)}
                placeholder="123456"
                mono
              />
              <Button
                type="button"
                size="sm"
                loading={pending}
                onClick={() =>
                  startTransition(async () => {
                    setError(null)
                    const result = await enableTotpAction(setup.secret, code)
                    if (result.ok) {
                      setRecovery(result.recovery)
                      setSetup(null)
                      setCode('')
                      toast.push('Второй фактор включён', 'ok')
                    } else setError(result.error)
                  })
                }
              >
                Включить
              </Button>
            </div>
          </div>
        ) : totpEnabled ? (
          <div className={css.securityCard}>
            <div className={css.securityStatusRow}>
              <div className={css.securityStatusCopy}>
                <p className={css.panelName}>Включён</p>
                <p className={css.memberEmail}>Резервных кодов: {recoveryLeft}</p>
              </div>
              <div className={css.securityTotpRow}>
                <TextField
                  label="Код из приложения"
                  labelHidden
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={code}
                  onChange={event => setCode(event.target.value)}
                  placeholder="Код из приложения"
                  mono
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={pending}
                  onClick={() =>
                    startTransition(async () => {
                      setError(null)
                      const result = await disableTotpAction(code)
                      if (result.ok) {
                        setCode('')
                        toast.push('Второй фактор выключен', 'ok')
                      } else setError(result.error ?? 'Не удалось выключить')
                    })
                  }
                >
                  Выключить
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className={css.securityCard}>
            <div className={css.securityStatusRow}>
              <p className={css.panelName}>Не настроен</p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={pending}
                onClick={() =>
                  startTransition(async () => {
                    setError(null)
                    setSetup(await startTotpSetupAction())
                  })
                }
              >
                Настроить
              </Button>
            </div>
          </div>
        )}

        {error ? <p role="alert" className={css.alert}>{error}</p> : null}
      </section>

      <section className={css.teamSection} aria-labelledby="security-log">
        <header className={css.securitySectionHead}>
          <div className={css.securitySectionCopy}>
            <h2 id="security-log" className={css.teamTitle}>Журнал входов</h2>
            <p className={css.teamMeta}>Последние 30 событий.</p>
          </div>
        </header>

        {log.length === 0 ? (
          <div className={css.securityEmptyCard}>
            <EmptyState
              icon={<ShellIcon name="shield" className="size-[18px]" />}
              title="Пока пусто"
              hint="Здесь появятся входы, выходы и попытки с вашей почтой."
            />
          </div>
        ) : (
          <div className={css.securityCard}>
            <ul className={css.securityList} aria-label="Журнал входов">
              {log.map(row => (
                <li key={row.id} className={css.securityListRow}>
                  <span className={css.panelName}>
                    {EVENT_LABELS[row.kind] ?? row.kind}
                    {row.circuit === 'staff' ? (
                      <span className={css.panelMeta}> · в приложении</span>
                    ) : null}
                  </span>
                  <span className={css.panelDate}>
                    {[row.ip, stamped(row.createdAt)].filter(Boolean).join(' · ')}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <Modal
        title="Выйти на других устройствах?"
        open={confirmRevoke}
        onClose={() => { if (!pending) setConfirmRevoke(false) }}
        footer={(
          <>
            <Button type="button" variant="secondary" size="sm" disabled={pending} onClick={() => setConfirmRevoke(false)}>
              Отмена
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              loading={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await revokeOtherSessionsAction()
                  setConfirmRevoke(false)
                  toast.push(`Завершено сеансов: ${result.closed}`, 'ok')
                })
              }
            >
              Выйти
            </Button>
          </>
        )}
      >
        <p className={css.hint}>
          На этом устройстве вход останется. На остальных сеансы закроются —
          для продолжения работы понадобится войти снова.
        </p>
      </Modal>
    </main>
  )
}

export function SecurityPanel(props: {
  currentSessionId: string | null
  totpEnabled: boolean
  recoveryLeft: number
  devices: DeviceRow[]
  staffDevices: DeviceRow[]
  log: LogRow[]
}) {
  return (
    <ToastProvider>
      <SecurityPanelBody {...props} />
    </ToastProvider>
  )
}
