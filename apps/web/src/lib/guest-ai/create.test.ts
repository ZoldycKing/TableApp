import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  reserveGuestIpDraft: vi.fn(),
  runGuestAiReply: vi.fn(),
  insert: vi.fn(),
}))

vi.mock('./limits', () => ({
  reserveGuestIpDraft: mocks.reserveGuestIpDraft,
}))

vi.mock('./reply', () => ({
  runGuestAiReply: mocks.runGuestAiReply,
}))

vi.mock('@tableapp/db', () => ({
  db: {
    insert: () => ({ values: mocks.insert }),
  },
  guestAiDrafts: {},
}))

import { createGuestAiDraft } from './create'

describe('createGuestAiDraft', () => {
  beforeEach(() => {
    mocks.reserveGuestIpDraft.mockReset()
    mocks.runGuestAiReply.mockReset()
    mocks.insert.mockReset()
    mocks.reserveGuestIpDraft.mockResolvedValue({ ok: true })
    mocks.runGuestAiReply.mockResolvedValue({
      ok: true,
      reply: { message: 'Понял запрос и соберу экраны списка и формы.', proposal: null },
    })
    mocks.insert.mockResolvedValue(undefined)
  })

  it('отклоняет пустой текст', async () => {
    const result = await createGuestAiDraft({
      text: '   ',
      honeypot: '',
      startedAt: new Date(Date.now() - 5_000).toISOString(),
      headers: new Headers(),
    })
    expect(result.ok).toBe(false)
  })

  it('создаёт черновик и loginPath', async () => {
    const result = await createGuestAiDraft({
      text: 'Нужен учёт заявок',
      honeypot: '',
      startedAt: new Date(Date.now() - 5_000).toISOString(),
      headers: new Headers({ 'x-forwarded-for': '203.0.113.10' }),
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.draft.draftId).toMatch(/^gad_/)
    expect(result.draft.claimToken.length).toBeGreaterThan(10)
    expect(result.draft.loginPath).toContain('/login?next=')
    expect(result.draft.loginPath).toContain(encodeURIComponent('/guest-ai/continue?'))
    expect(result.draft.reply.message).toContain('Понял')
    expect(result.draft.hasFile).toBe(false)
    expect(mocks.insert).toHaveBeenCalled()
  })

  it('отдаёт 429 при лимите IP', async () => {
    mocks.reserveGuestIpDraft.mockResolvedValue({ ok: false, error: 'Слишком много' })
    const result = await createGuestAiDraft({
      text: 'Заявки',
      honeypot: '',
      startedAt: new Date(Date.now() - 5_000).toISOString(),
      headers: new Headers(),
    })
    expect(result).toMatchObject({ ok: false, status: 429 })
  })
})
