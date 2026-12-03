/** Session hand-off: Сегодня slot row → Заказы board filter. */
export const FLOWER_ORDERS_SLOT_FILTER_KEY = 'flower-orders-slot-filter'

export function stashFlowerOrdersSlotFilter(slotLabel: string) {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.setItem(FLOWER_ORDERS_SLOT_FILTER_KEY, slotLabel)
  } catch {
    /* ignore quota / private mode */
  }
}

export function takeFlowerOrdersSlotFilter() {
  if (typeof window === 'undefined') return ''
  try {
    const value = window.sessionStorage.getItem(FLOWER_ORDERS_SLOT_FILTER_KEY) || ''
    window.sessionStorage.removeItem(FLOWER_ORDERS_SLOT_FILTER_KEY)
    return value
  } catch {
    return ''
  }
}
