/** Token inserted into payment description templates. */
export const PAY_TITLE_TOKEN = '{{title}}'

export type PayDescriptionPart =
  | { type: 'text'; text: string }
  | { type: 'title' }

/** Split a stored template into text segments and title tokens. */
export function parsePayDescription(value: string): PayDescriptionPart[] {
  if (!value.includes(PAY_TITLE_TOKEN)) return [{ type: 'text', text: value }]
  const parts: PayDescriptionPart[] = []
  const chunks = value.split(PAY_TITLE_TOKEN)
  chunks.forEach((text, index) => {
    if (text) parts.push({ type: 'text', text })
    if (index < chunks.length - 1) parts.push({ type: 'title' })
  })
  return parts.length ? parts : [{ type: 'text', text: '' }]
}

/** Serialize contenteditable children back to a template string. */
export function serializePayDescription(root: ParentNode): string {
  let out = ''
  for (const node of Array.from(root.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      out += node.textContent ?? ''
      continue
    }
    if (!(node instanceof HTMLElement)) continue
    if (node.dataset.token === 'title') {
      out += PAY_TITLE_TOKEN
      continue
    }
    out += serializePayDescription(node)
  }
  return out.slice(0, 200)
}

export function payDescriptionHasTitle(value: string): boolean {
  return value.includes(PAY_TITLE_TOKEN)
}

/** Insert the title token at the end if missing (used by «+ Поле»). */
export function insertPayTitleToken(value: string): string {
  if (value.includes(PAY_TITLE_TOKEN)) return value.slice(0, 200)
  const next = `${value}${PAY_TITLE_TOKEN}`
  return next.slice(0, 200)
}
