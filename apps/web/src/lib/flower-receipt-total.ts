/** Parse receipt payload JSON into a money total for sticky/desktop totals. */
export function flowerReceiptTotalFromPayload(value: unknown): number {
  if (typeof value !== 'string' || !value.trim()) return 0
  try {
    const parsed = JSON.parse(value) as { lines?: { qty?: number; price?: number }[] }
    return (parsed.lines ?? []).reduce((sum, line) => {
      const qty = Number(line.qty)
      const price = Number(line.price)
      if (!Number.isFinite(qty) || !Number.isFinite(price)) return sum
      return sum + qty * price
    }, 0)
  } catch {
    return 0
  }
}
