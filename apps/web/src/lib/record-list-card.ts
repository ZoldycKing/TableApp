import type { Field } from '@tableapp/schema'

/** Fields that make a compact CRM-style record card (status / deadline / money / paid). */
export function recordCardFields(fields: readonly Field[], titleFieldId?: string | null) {
  const rest = fields.filter(field => field.id !== titleFieldId)
  const status = rest.find(field => field.type === 'single_select' && /статус|status/i.test(field.name))
    ?? rest.find(field => field.type === 'single_select')
  const deadline = rest.find(field => (field.type === 'date' || field.type === 'datetime') && /срок|дедлайн|deadline|due/i.test(field.name))
    ?? rest.find(field => field.type === 'date' || field.type === 'datetime')
  const amount = rest.find(field => field.type === 'number' && (field.options.format === 'currency' || /сумм|amount|price|стоим/i.test(field.name)))
  const paid = rest.find(field => field.type === 'checkbox' && /оплач|paid|pay/i.test(field.name))
  return { status, deadline, amount, paid }
}

export function hasCrmCardFields(fields: readonly Field[], titleFieldId?: string | null) {
  const card = recordCardFields(fields, titleFieldId)
  return !!(card.status || card.deadline || card.amount || card.paid)
}
