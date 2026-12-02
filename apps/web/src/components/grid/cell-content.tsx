import type { Field } from '@tableapp/schema'
import { AttachmentPreview } from '@/components/file-upload'
import { Avatar } from '@/components/ui'
import { displayChoiceColor } from '@/lib/choice-color'
import { formatCell } from '@/lib/format'
import { builderV2IsMoneyFieldLabel } from '@/lib/builder-v2-money'
import type { WorkspacePerson } from '@/lib/workspace-people'
import { personLabel } from '@/lib/workspace-people'

const CHOICE_COLORS: Record<string, string> = {
  gray: 'bg-slate-100 text-slate-700',
  red: 'bg-red-100 text-red-700',
  orange: 'bg-orange-100 text-orange-700',
  amber: 'bg-amber-100 text-amber-800',
  yellow: 'bg-yellow-100 text-yellow-800',
  lime: 'bg-lime-100 text-lime-800',
  green: 'bg-green-100 text-green-700',
  teal: 'bg-teal-100 text-teal-700',
  cyan: 'bg-cyan-100 text-cyan-700',
  blue: 'bg-accent-100 text-accent-700',
  indigo: 'bg-indigo-100 text-indigo-700',
  violet: 'bg-violet-100 text-violet-700',
  purple: 'bg-purple-100 text-purple-700',
  pink: 'bg-pink-100 text-pink-700',
  rose: 'bg-rose-100 text-rose-700',
}

type TitleIndex = Record<string, { id: string; title: string }[]>

function titlesFor(field: Field, relatedTitles: TitleIndex | undefined): { id: string; title: string }[] {
  if (!relatedTitles || field.type !== 'relation') return []
  return relatedTitles[field.options.tableId] ?? []
}

function moneyField(field: Field): boolean {
  return field.type === 'number' && (field.options.format === 'currency' || builderV2IsMoneyFieldLabel(field.name))
}

function formatMoneyDisplay(value: unknown, precision = 2): string {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return ''
  return new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'RUB',
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  }).format(n)
}

function PersonCell({ person }: { person: WorkspacePerson }) {
  const label = personLabel(person)
  return (
    <span className="flex min-w-0 items-center gap-2 overflow-hidden whitespace-nowrap">
      <Avatar id={person.id} size={22} label={label} className="shrink-0" />
      <span className="min-w-0 truncate">{label}</span>
    </span>
  )
}

export function ChoiceChip({ name, color }: { name: string; color: string }) {
  const tone = displayChoiceColor(name, color)
  return (
    <span className={`inline-block max-w-full truncate rounded-full px-2 py-0.5 text-xs whitespace-nowrap ${CHOICE_COLORS[tone] ?? CHOICE_COLORS.gray}`}>
      {name}
    </span>
  )
}

export function CellContent({
  field,
  value,
  relatedTitles,
  people = [],
}: {
  field: Field
  value: unknown
  relatedTitles?: TitleIndex
  people?: WorkspacePerson[]
}) {
  if (field.type === 'relation') {
    const ids = Array.isArray(value) ? value.map(String) : []
    if (ids.length === 0) return null
    const options = titlesFor(field, relatedTitles)
    return (
      <span className="flex items-center gap-1 overflow-hidden whitespace-nowrap">
        {ids.map((id) => (
          <span
            key={id}
            className="shrink-0 rounded border border-[var(--color-border-subtle)] px-1.5 py-0.5 text-xs"
          >
            {options.find((option) => option.id === id)?.title ?? 'Строка удалена'}
          </span>
        ))}
      </span>
    )
  }

  if (field.type === 'attachment' || field.type === 'image') {
    return <AttachmentPreview value={Array.isArray(value) ? (value as never[]) : []} />
  }

  if (field.type === 'lookup') {
    const values = Array.isArray(value) ? value : []
    const text = values.filter((item) => item !== null && item !== '').map(String).join(', ')
    return text ? <span className="block truncate text-[var(--color-ink-muted)]">{text}</span> : null
  }

  if (field.type === 'checkbox') {
    return (
      <span className="flex h-full items-center">
        <span
          className={`inline-flex h-4 w-4 items-center justify-center rounded border text-[10px] ${
            value ? 'border-accent-600 bg-accent-600 text-white' : 'border-[var(--color-border)]'
          }`}
        >
          {value ? '✓' : ''}
        </span>
      </span>
    )
  }

  if (field.type === 'single_select' && value) {
    const choice = field.options.choices.find((c) => c.id === value)
    if (!choice) return null
    return <ChoiceChip name={choice.name} color={choice.color} />
  }

  if (field.type === 'member') {
    const ids = Array.isArray(value) ? value.map(String) : []
    const person = people.find((item) => ids.includes(item.id))
    if (!person) return ids.length ? <span className="block truncate text-[var(--color-ink-muted)]">Участник удалён</span> : null
    return <PersonCell person={person} />
  }

  if (field.type === 'email' && typeof value === 'string' && value) {
    const person = people.find((item) => item.email.toLowerCase() === value.toLowerCase())
    if (person) return <PersonCell person={person} />
  }

  if (field.type === 'number' && moneyField(field) && value !== null && value !== undefined && value !== '') {
    const precision = Number.isFinite(field.options.precision) ? Math.max(field.options.precision, 2) : 2
    const text = formatMoneyDisplay(value, precision)
    return text ? <span title={text} className="block truncate text-right tabular-nums">{text}</span> : null
  }

  const text = formatCell(field, value)
  if (!text) return null

  const numeric = field.type === 'number' || field.type === 'rollup' || field.type === 'count'
  return <span title={text} className={numeric ? 'block truncate text-right tabular-nums' : 'block truncate'}>{text}</span>
}
