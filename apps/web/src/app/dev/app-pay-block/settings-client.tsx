'use client'

import { useState } from 'react'
import type { AppV2Node } from '@tableapp/schema/app-v2'
import { BuilderPaySettings } from '@/components/builder/v2/pay-block'

type PayNode = Extract<AppV2Node, { type: 'pay' }>

const table = {
  id: 'bookings',
  name: 'Записи',
  primaryFieldId: 'title',
  fields: [
    { id: 'title', name: 'Клиент', type: 'text' as const },
    { id: 'amount', name: 'Сумма', type: 'number' as const },
  ],
  views: [],
}

export function DevPaySettings({
  shopConnected,
  prepay = false,
}: {
  shopConnected: boolean
  prepay?: boolean
}) {
  const [node, setNode] = useState<PayNode>({
    id: 'pay_demo',
    name: 'Оплатить',
    type: 'pay',
    label: 'Оплатить',
    amount: { kind: 'field', fieldId: 'amount' },
    mode: prepay ? 'prepay_percent' : 'full',
    ...(prepay ? { prepayPercent: 30 } : {}),
    descriptionTemplate: 'Оплата «{{title}}»',
    visibleTo: null,
    visibleWhen: null,
  })
  return (
    <BuilderPaySettings
      node={node}
      table={table}
      appId="app_dev_pay"
      paymentsConnected={shopConnected}
      paymentsAvailable
      onChange={setNode}
    />
  )
}
