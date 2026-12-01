import { readFile } from 'node:fs/promises'
import { describe, expect, it } from 'vitest'
import {
  explainReadFailure,
  fileIssueAction,
  fileIssueText,
  probeFile,
} from './file-probe'

const fixture = async (name: string) =>
  new Uint8Array(await readFile(new URL(`../fixtures/${name}`, import.meta.url)))

function cp1251(text: string): Uint8Array {
  const map: Record<string, number> = {}
  const alphabet = 'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдежзийклмнопрстуфхцчшщъыьэюя'
  alphabet.split('').forEach((ch, i) => {
    map[ch] = 0xc0 + i
  })
  return new Uint8Array([...text].map((ch) => map[ch] ?? ch.charCodeAt(0)))
}

describe('probeFile · каталог A', () => {
  it('пустой файл — fatal', () => {
    const probe = probeFile(new Uint8Array(), 'a.csv')
    expect(probe.fatal).toMatch(/пуст/i)
    expect(probe.issues).toEqual([{ kind: 'empty' }])
  })

  it('.xls — понятный fatal', async () => {
    const probe = probeFile(await fixture('old.xls'), 'old.xls')
    expect(probe.fatal).toMatch(/\.xls/)
    expect(probe.issues[0]?.kind).toBe('xls')
    expect(fileIssueAction(probe.issues[0]!)).toMatch(/xlsx/i)
  })

  it('OLE/пароль — fatal без разбора exceljs', async () => {
    const probe = probeFile(await fixture('password.xls'), 'secret.xlsx')
    expect(probe.fatal).toMatch(/парол/i)
    expect(probe.issues).toEqual([{ kind: 'password' }])
  })

  it('битый ZIP — corrupt', async () => {
    const probe = probeFile(await fixture('corrupt.xlsx'), 'corrupt.xlsx')
    // Сигнатура ZIP есть → fatal может быть null на probe, ошибка придёт от exceljs;
    // но если central directory пуст/битый, probe не обязан падать.
    expect(probe.issues.every((issue) => issue.kind !== 'password')).toBe(true)
    const explained = explainReadFailure(new Error('Corrupt zip: missing central directory'), await fixture('corrupt.xlsx'))
    expect(explained).toMatch(/поврежд|xlsx/i)
  })

  it('макросы, сводные и картинки — мягкие issues', async () => {
    const probe = probeFile(await fixture('extras.xlsx'), 'book.xlsm')
    expect(probe.fatal).toBeNull()
    expect(probe.issues.some((issue) => issue.kind === 'macros')).toBe(true)
    expect(probe.issues.some((issue) => issue.kind === 'pivots')).toBe(true)
    expect(probe.issues.some((issue) => issue.kind === 'images')).toBe(true)
    for (const issue of probe.issues) {
      expect(fileIssueText(issue).length).toBeGreaterThan(10)
      expect(fileIssueAction(issue)).toBeTruthy()
    }
  })

  it('CSV: кодировка windows-1251 и разделитель ;', () => {
    const bytes = cp1251('Клиент;Сумма\nИванов;1000')
    const probe = probeFile(bytes, 'list.csv')
    expect(probe.fatal).toBeNull()
    expect(probe.encoding).toBe('windows-1251')
    expect(probe.delimiter).toBe(';')
    expect(probe.issues.map((issue) => issue.kind).sort()).toEqual(['delimiter', 'encoding'])
  })

  it('explainReadFailure узнаёт пароль по тексту ошибки', () => {
    expect(explainReadFailure(new Error('File is encrypted'))).toMatch(/парол/i)
  })
})
