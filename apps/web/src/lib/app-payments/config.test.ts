import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe('app payments access config', () => {
  it('флаг выключен по умолчанию', async () => {
    vi.stubEnv('PAYMENTS_ENABLED', '')
    const { appPaymentsFlagEnabled, appPaymentsPlanAllowed } = await import('./config')
    expect(appPaymentsFlagEnabled()).toBe(false)
    expect(appPaymentsPlanAllowed('business')).toBe(true)
    expect(appPaymentsPlanAllowed('scale')).toBe(true)
    expect(appPaymentsPlanAllowed('free')).toBe(false)
    expect(appPaymentsPlanAllowed('start')).toBe(false)
  })

  it('флаг принимает 1/true/yes', async () => {
    vi.stubEnv('PAYMENTS_ENABLED', 'true')
    const { appPaymentsFlagEnabled } = await import('./config')
    expect(appPaymentsFlagEnabled()).toBe(true)
  })

  it('webhook URL без имён env', async () => {
    vi.stubEnv('SITE_URL', 'https://example.test')
    const { appPaymentsWebhookUrl } = await import('./config')
    expect(appPaymentsWebhookUrl()).toBe('https://example.test/api/app-payments/yookassa')
  })
})
