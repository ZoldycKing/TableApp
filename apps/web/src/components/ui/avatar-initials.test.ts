import { describe, expect, it } from 'vitest'
import { avatarInitials } from './avatar-initials'

describe('avatarInitials', () => {
  it('пропускает оргформу и кавычки', () => {
    expect(avatarInitials('ООО «Ромашка»')).toBe('Р')
    expect(avatarInitials('ИП Иванов')).toBe('И')
    expect(avatarInitials('ЗАО "Песок"')).toBe('П')
  })

  it('берёт инициалы из двух слов', () => {
    expect(avatarInitials('Иван Петров')).toBe('ИП')
  })

  it('берёт первую букву одного слова', () => {
    expect(avatarInitials('Ромашка')).toBe('Р')
  })
})
