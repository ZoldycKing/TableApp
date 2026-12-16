import { describe, expect, it } from 'vitest'
import { buildGuestSheetPreview, guestAiFileExtension, validateGuestAiFile } from './file'

describe('guest-ai file', () => {
  it('принимает csv/tsv/xlsx по имени', () => {
    expect(guestAiFileExtension('a.CSV')).toBe('.csv')
    expect(guestAiFileExtension('b.tsv')).toBe('.tsv')
    expect(guestAiFileExtension('c.xlsx')).toBe('.xlsx')
    expect(guestAiFileExtension('d.pdf')).toBeNull()
  })

  it('проверяет размер и тип', () => {
    const ok = new File(['a,b\n1,2'], 'demo.csv', { type: 'text/csv' })
    expect(validateGuestAiFile(ok)).toEqual({ ok: true })
    const bad = new File(['x'], 'demo.pdf', { type: 'application/pdf' })
    expect(validateGuestAiFile(bad).ok).toBe(false)
  })

  it('строит превью из CSV', async () => {
    const csv = 'Клиент,Сумма\nИван,100\nМария,200\n'
    const bytes = new TextEncoder().encode(csv)
    const result = await buildGuestSheetPreview(bytes, 'orders.csv')
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.preview.columns).toEqual(['Клиент', 'Сумма'])
    expect(result.preview.rowCount).toBe(2)
    expect(result.preview.sampleRows[0]).toEqual(['Иван', '100'])
  })
})
