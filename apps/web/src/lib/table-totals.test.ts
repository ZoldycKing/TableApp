import { describe, expect, it } from 'vitest'
import { normalizeFieldOptions, type Field } from '@tableapp/schema'
import { groupCurrencySum, recordsLabel, tableTotals } from './table-totals'

const field = (partial: { id: string; name: string; type: Field['type']; options?: unknown }): Field => ({
  id: partial.id,
  tableId: 't',
  name: partial.name,
  description: null,
  position: 'a0',
  type: partial.type,
  options: normalizeFieldOptions(partial.type, partial.options ?? {}),
}) as Field

describe('tableTotals', () => {
  const amount = field({
    id: 'sum',
    name: 'Сумма',
    type: 'number',
    options: { format: 'currency', currency: 'RUB', precision: 2 },
  })
  const paid = field({ id: 'paid', name: 'Оплачено', type: 'checkbox' })
  const name = field({ id: 'name', name: 'Клиент', type: 'text' })

  it('returns null without currency columns', () => {
    expect(tableTotals([{ id: 'r1', position: 'a', data: { name: 'A' } }], [name, paid])).toBeNull()
  })

  it('sums currency and checkbox ratios with russian plurals', () => {
    const rows = [
      { id: 'r1', position: 'a', data: { sum: 1_250_000.5, paid: false } },
      { id: 'r2', position: 'b', data: { sum: 89_000, paid: true } },
      { id: 'r3', position: 'c', data: { sum: 455_000, paid: true } },
    ]
    const totals = tableTotals(rows, [name, amount, paid])
    expect(totals?.rowLabel).toBe('3 записи')
    expect(totals?.currencies[0]?.total).toBe(1_794_000.5)
    expect(totals?.checkboxes[0]?.label).toBe('2 из 3')
    expect(totals?.mobileLabel).toContain('3 записи ·')
    expect(totals?.mobileLabel).toMatch(/₽/)
  })

  it('formats group header sum', () => {
    const label = groupCurrencySum(
      [{ id: 'r1', position: 'a', data: { sum: 100 } }, { id: 'r2', position: 'b', data: { sum: 50.5 } }],
      [amount],
    )
    expect(label).toMatch(/150/)
    expect(label).toMatch(/₽/)
  })

  it('uses correct plurals', () => {
    expect(recordsLabel(1)).toBe('1 запись')
    expect(recordsLabel(2)).toBe('2 записи')
    expect(recordsLabel(5)).toBe('5 записей')
    expect(recordsLabel(21)).toBe('21 запись')
  })
})
