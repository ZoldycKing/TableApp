import { describe, expect, it, vi } from 'vitest'

vi.mock('@tableapp/db', () => {
  const pending = {
    id: 'pay_pending',
    chargeAmount: 15_000,
    confirmationUrl: 'https://pay.example/pending',
    status: 'pending',
  }
  return {
    db: {
      select: () => ({
        from: () => ({
          where: () => ({
            orderBy: () => ({
              limit: async () => [pending],
            }),
          }),
        }),
      }),
      insert: () => ({ values: async () => { throw new Error('не должны вставлять дубль') } }),
      update: () => ({ set: () => ({ where: async () => [] }) }),
    },
    appPayments: {
      appId: 'appId',
      tableId: 'tableId',
      rowId: 'rowId',
      status: 'status',
      createdAt: 'createdAt',
      id: 'id',
    },
  }
})

vi.mock('./config', () => ({
  appPaymentsAccess: async () => ({ ok: true, planId: 'business' }),
  appPaymentsProviderMode: () => 'mock',
}))

vi.mock('./shop', () => ({
  loadShopCredentials: async () => ({ shopId: '1', secretKey: 'test_key', fiscalEnabled: false }),
}))

vi.mock('./status-field', () => ({
  writePaymentStatusToRow: async () => {},
}))

vi.mock('./provider', () => ({
  merchantProvider: () => ({
    create: async () => { throw new Error('не должны создавать дубль') },
  }),
}))

describe('startAppPayment idempotency', () => {
  it('повторно отдаёт pending confirmationUrl', async () => {
    const { startAppPayment } = await import('./create')
    const first = await startAppPayment('ws', 'user', {
      appId: 'app_1',
      tableId: 'table_1',
      rowId: 'row_1',
      amountKopecks: 15_000,
      mode: 'full',
    })
    expect(first).toEqual({
      ok: true,
      paymentId: 'pay_pending',
      confirmationUrl: 'https://pay.example/pending',
      chargeKopecks: 15_000,
      reused: true,
    })
  })
})
