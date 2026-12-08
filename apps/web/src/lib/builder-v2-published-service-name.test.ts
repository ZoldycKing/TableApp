import { describe, expect, it } from 'vitest'
import { serviceClientDisplayName } from './builder-v2-published'

describe('serviceClientDisplayName', () => {
  it('prefers the clients-table name over phone and email', () => {
    expect(serviceClientDisplayName({
      name: 'Антон Гусев',
      phone: '+7 903 555-00-11',
      email: 'a.gusev@mail.ru',
    })).toBe('Антон Гусев')
  })

  it('falls back to phone, then email — never a workspace seed name', () => {
    expect(serviceClientDisplayName({
      name: '  ',
      phone: '+7 921 444-66-77',
      email: 'm.sidorova@yandex.ru',
    })).toBe('+7 921 444-66-77')
    expect(serviceClientDisplayName({
      name: null,
      phone: '',
      email: 'm.sidorova@yandex.ru',
    })).toBe('m.sidorova@yandex.ru')
  })
})
