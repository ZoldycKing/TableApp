'use client'

import { useMemo, useState } from 'react'
import {
  APP_PAYMENT_ROW_STATUS_LABELS,
  type AppPaymentRowStatus,
} from '@tableapp/schema'
import type { AppV2, AppV2Node } from '@tableapp/schema/app-v2'
import { ProtoIcon } from '@/components/builder/prototype/icons'
import proto from '@/components/builder/prototype/prototype.module.css'
import { BuilderV2AppFrame, BuilderV2Theme } from '@/components/builder/v2/app-frame'
import {
  BuilderPayPreview,
  BuilderPaySettings,
  PayStatusBadge,
} from '@/components/builder/v2/pay-block'
import { ToastProvider } from '@/components/ui'
import css from './page.module.css'

type PayNode = Extract<AppV2Node, { type: 'pay' }>

const table = {
  id: 'bookings',
  name: 'Записи',
  primaryFieldId: 'title',
  fields: [
    { id: 'title', name: 'Услуга', type: 'text' as const },
    { id: 'client', name: 'Клиент', type: 'text' as const },
    { id: 'amount', name: 'Сумма', type: 'number' as const },
    {
      id: 'pay',
      name: 'Оплата',
      type: 'single_select' as const,
      choices: (Object.keys(APP_PAYMENT_ROW_STATUS_LABELS) as AppPaymentRowStatus[]).map(status => ({
        id: `sel_${status}`,
        name: APP_PAYMENT_ROW_STATUS_LABELS[status],
      })),
    },
  ],
  views: [],
}

const BLOCKS = [
  { id: 'h1', name: 'Стрижка', kind: 'Заголовок', icon: 'text' as const },
  { id: 'f_client', name: 'Клиент', kind: 'Поле', icon: 'user' as const },
  { id: 'f_amount', name: 'Сумма', kind: 'Поле', icon: 'wallet' as const },
  { id: 'f_pay', name: 'Оплата', kind: 'Поле', icon: 'tag' as const },
  { id: 'pay', name: 'Оплатить', kind: 'Оплатить', icon: 'action' as const },
]

function demoApp(screenId: string): AppV2 {
  return {
    formatVersion: 2,
    id: 'app_dev_pay',
    workspaceId: 'ws_dev',
    name: 'Запись клиентов',
    slug: 'zapis-klientov',
    purpose: 'business',
    appearance: { navigation: 'tabs', icon: 'calendar' },
    theme: { accent: 'scatta', scheme: 'light', logoKey: null, iconKey: null },
    roles: [
      { id: 'owner', name: 'Владелец' },
      { id: 'client', name: 'Клиент' },
    ],
    authentication: {
      mode: 'invite_only',
      defaultRoleId: 'client',
      members: [{ email: 'anna@example.ru', roleIds: ['client'], company: '' }],
    },
    homeScreenId: 'scr_list',
    screens: [
      {
        id: 'scr_list',
        name: 'Записи',
        icon: 'calendar',
        navigation: true,
        audience: { kind: 'roles', roleIds: ['owner', 'client'] },
        contextTableId: null,
        rootIds: [],
        events: { enter: null },
      },
      {
        id: screenId,
        name: 'Запись',
        icon: 'clipboard',
        navigation: false,
        audience: { kind: 'roles', roleIds: ['owner', 'client'] },
        contextTableId: 'bookings',
        rootIds: [],
        events: { enter: null },
      },
    ],
    nodes: [],
    sources: [],
    workflows: [],
    policy: { tables: [], workflows: [] },
  }
}

function defaultPayNode(mode: PayNode['mode']): PayNode {
  return {
    id: 'pay_demo',
    name: 'Оплатить',
    type: 'pay',
    label: 'Оплатить',
    amount: { kind: 'field', fieldId: 'amount' },
    mode,
    ...(mode === 'prepay_percent' ? { prepayPercent: 30 } : {}),
    ...(mode === 'prepay_fixed' ? { prepayFixedRubles: 500 } : {}),
    descriptionTemplate: 'Оплата «{{title}}»',
    visibleTo: null,
    visibleWhen: null,
  }
}

function RecordFacts({ status }: { status: AppPaymentRowStatus }) {
  return (
    <div className={css.facts}>
      <h2 className={css.recordTitle}>Стрижка</h2>
      <dl className={css.facts}>
        <div className={css.fact}><dt>Клиент</dt><dd>Анна Ким</dd></div>
        <div className={css.fact}><dt>Сумма</dt><dd>1 500 ₽</dd></div>
        <div className={css.fact}><dt>Оплата</dt><dd><PayStatusBadge status={status} /></dd></div>
      </dl>
    </div>
  )
}

function BuilderShell({
  shopConnected,
  mode,
}: {
  shopConnected: boolean
  mode: PayNode['mode']
}) {
  const [node, setNode] = useState<PayNode>(() => defaultPayNode(mode))
  const previewCharge = mode === 'prepay_percent' ? 45_000 : mode === 'prepay_fixed' ? 50_000 : 150_000

  return (
    <div className={`${proto.editor} ${css.shell}`} data-dev-pay-shell="builder">
      <header className={proto.header}>
        <div className={proto.brandArea}>
          <span className={proto.studioName}>Запись клиентов</span>
          <span className={proto.draftTag}>Черновик</span>
        </div>
        <div className={proto.modeSeg} role="tablist" aria-label="Режим">
          <button type="button" aria-current="page">Экраны</button>
          <button type="button">Просмотр</button>
        </div>
        <div className={proto.headerActions}>
          <button type="button" className={proto.publishButton}>Опубликовать</button>
        </div>
      </header>

      <div className={`${proto.workspace} ${css.builderWorkspace}`} data-editing="true" data-panel="properties">
        <section className={css.canvasPane} data-area="canvas" aria-label="Холст">
          <div className={css.canvasCard}>
            <p className={css.canvasScreen}>Запись</p>
            <RecordFacts status="unpaid" />
            <section className={`${proto.canvasBlock} ${css.paySelect}`} data-kind="pay" data-editing="true" data-selected="true">
              <span className={proto.blockPick} aria-hidden="true"><span>Оплатить</span></span>
              <BuilderPayPreview
                status="unpaid"
                chargeKopecks={previewCharge}
                amountKopecks={150_000}
                shopConnected={shopConnected}
                label={node.label}
                editing
              />
            </section>
          </div>
        </section>

        <aside className={`${proto.properties} ${css.propertiesPane}`} data-area="properties" aria-label="Свойства">
          <div className={proto.panelHeading}>
            <h2>Свойства</h2>
          </div>

          <div className={`${proto.blocksSection} ${css.blocksPane}`}>
            <div className={proto.panelHeading}><h2>Блоки</h2></div>
            <ul className={proto.blocksList} aria-label="Блоки экрана">
              {BLOCKS.map(block => (
                <li
                  key={block.id}
                  className={proto.blockRow}
                  data-selected={block.id === 'pay' || undefined}
                >
                  <button type="button" className={proto.blockRowMain} aria-current={block.id === 'pay' ? 'true' : undefined}>
                    <span className={proto.elementMark}><ProtoIcon name={block.icon} size={18} /></span>
                    <span className={proto.blockRowLabel}>
                      <strong>{block.name}</strong>
                      <small>{block.kind}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className={css.inspectorPane}>
            <div className={proto.inspectorHeading}>
              <span className={proto.elementMark}><ProtoIcon name="action" size={18} /></span>
              <h2>Оплатить</h2>
            </div>
            <BuilderPaySettings
              node={node}
              table={table}
              appId="app_dev_pay"
              paymentsConnected={shopConnected}
              paymentsAvailable
              onChange={setNode}
            />
          </div>
        </aside>
      </div>
    </div>
  )
}

function PublishedShell({
  status,
  shopConnected,
  mode = 'full',
}: {
  status: AppPaymentRowStatus
  shopConnected: boolean
  mode?: PayNode['mode']
}) {
  const screenId = 'scr_record'
  const app = useMemo(() => demoApp(screenId), [])
  const chargeKopecks = mode === 'prepay_percent' ? 45_000 : mode === 'prepay_fixed' ? 50_000 : 150_000

  return (
    <div className={css.publishedShell} data-dev-pay-shell="published">
      <BuilderV2Theme app={app}>
        <BuilderV2AppFrame
          app={app}
          screenId={screenId}
          title=""
          back={() => undefined}
          deviceMode="auto"
          fullScreen
          headerAction={<span className={css.userChip}>Анна Ким</span>}
          onNavigate={() => undefined}
        >
          <div className={css.publishedCard}>
            <RecordFacts status={status} />
            <BuilderPayPreview
              status={status}
              chargeKopecks={chargeKopecks}
              amountKopecks={150_000}
              shopConnected={shopConnected}
              label="Оплатить"
            />
          </div>
        </BuilderV2AppFrame>
      </BuilderV2Theme>
    </div>
  )
}

export function PayBlockDemo({ state }: { state?: string }) {
  const mode: PayNode['mode'] =
    state === 'settings-prepay' || state === 'settings-prepay-percent' || state === 'record-prepaid'
      ? 'prepay_percent'
      : state === 'settings-prepay-fixed'
        ? 'prepay_fixed'
        : 'full'
  const shopConnected = state !== 'settings-noshop' && state !== 'record-noshop'
  const isBuilder = !state
    || state.startsWith('settings')
  const status: AppPaymentRowStatus =
    state === 'record-paid' ? 'paid'
      : state === 'record-prepaid' ? 'prepaid'
        : state === 'record-pending' ? 'pending'
          : 'unpaid'

  return (
    <ToastProvider>
      {isBuilder ? (
        <BuilderShell shopConnected={shopConnected} mode={mode} />
      ) : (
        <PublishedShell status={status} shopConnected={shopConnected} mode={mode} />
      )}
    </ToastProvider>
  )
}
