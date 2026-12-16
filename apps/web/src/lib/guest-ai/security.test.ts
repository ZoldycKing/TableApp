import { describe, expect, it } from 'vitest'
import { checkGuestAntibot, hashClaimToken, hashIp, moscowDayKey, moscowHourKey, newClaimToken } from './security'
import { GUEST_AI_MIN_FILL_MS } from './config'

describe('guest-ai security', () => {
  it('отклоняет заполненный honeypot', () => {
    expect(checkGuestAntibot({
      honeypot: 'http://spam',
      startedAt: new Date(Date.now() - 5_000).toISOString(),
    })).toEqual({ ok: false, error: 'Запрос отклонён' })
  })

  it('отклоняет слишком быструю отправку', () => {
    const now = Date.now()
    expect(checkGuestAntibot({
      honeypot: '',
      startedAt: new Date(now - 100).toISOString(),
      now,
    })).toMatchObject({ ok: false })
  })

  it('принимает пустой honeypot и разумный startedAt', () => {
    const now = Date.now()
    expect(checkGuestAntibot({
      honeypot: '',
      startedAt: new Date(now - GUEST_AI_MIN_FILL_MS - 100).toISOString(),
      now,
    })).toEqual({ ok: true })
  })

  it('хэширует claim token стабильно', () => {
    const token = newClaimToken()
    expect(hashClaimToken(token)).toBe(hashClaimToken(token))
    expect(hashClaimToken(token)).not.toBe(hashClaimToken(newClaimToken()))
  })

  it('хэширует IP без раскрытия адреса', () => {
    expect(hashIp('1.2.3.4')).toMatch(/^[a-f0-9]{40}$/)
    expect(hashIp('1.2.3.4')).not.toContain('1.2.3')
  })

  it('ключи Москвы имеют ожидаемый формат', () => {
    expect(moscowDayKey(new Date('2026-06-15T12:00:00Z'))).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(moscowHourKey(new Date('2026-06-15T12:00:00Z'))).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}$/)
  })
})
