'use client'
import { useEffect, useState } from 'react'
import type { AppV2 } from '@tableapp/schema/app-v2'
import { Select } from '@/components/ui/select'
import { FLOWER_CATALOG_BUILTIN, normalizeFlowerCatalogCategories, type FlowerCatalogCategory, type FlowerCatalogKind } from '@/lib/flower-catalog-shared'
import { ProtoIcon } from '../prototype/icons'
import styles from '../prototype/prototype.module.css'
import ui from './view.module.css'
import shell from './app-frame.module.css'

const MAX_CATEGORIES = 40
const KINDS: Array<{ value: FlowerCatalogKind; label: string }> = [
  { value: 'bouquets', label: 'Букеты' },
  { value: 'flowers', label: 'Цветы' },
  { value: 'goods', label: 'Товары' },
]
const BUILTIN_IDS = new Set(FLOWER_CATALOG_BUILTIN.map(category => category.id))

function CategoryRow({ category, index, count, onPatch, onMove, onRemove }: {
  category: FlowerCatalogCategory
  index: number
  count: number
  onPatch: (patch: Partial<FlowerCatalogCategory>) => void
  onMove: (delta: -1 | 1) => void
  onRemove?: () => void
}) {
  const [name, setName] = useState(category.name)
  useEffect(() => { setName(category.name) }, [category.name])
  const title = category.name || `Категория ${index + 1}`
  return <div className={shell.categoryRow} data-hidden={category.hidden || undefined}>
    <input aria-label={`Название категории ${index + 1}`} maxLength={80} value={name}
      onChange={event => { setName(event.target.value); if (event.target.value.trim()) onPatch({ name: event.target.value.trim() }) }}
      onBlur={() => { if (!name.trim()) setName(category.name) }} />
    <Select label={`Тип: ${title}`} labelHidden value={category.kind} onValue={kind => onPatch({ kind: kind as FlowerCatalogKind })}
      options={KINDS.map(kind => ({ value: kind.value, label: kind.label }))} />
    <div className={shell.deliverySlotTools}>
      <button type="button" className={styles.textButton} aria-label={`${title}: выше`} disabled={index === 0} onClick={() => onMove(-1)}><ProtoIcon name="up" /></button>
      <button type="button" className={styles.textButton} aria-label={`${title}: ниже`} disabled={index === count - 1} onClick={() => onMove(1)}><ProtoIcon name="down" /></button>
      <button type="button" className={styles.textButton} aria-pressed={category.hidden} aria-label={`${title}: ${category.hidden ? 'показать' : 'скрыть'}`} title={category.hidden ? 'Скрыта на витрине' : 'Видна на витрине'} onClick={() => onPatch({ hidden: !category.hidden })}>
        <ProtoIcon name="eye" />
      </button>
      {onRemove ? <button type="button" className={styles.textButton} aria-label={`${title}: удалить`} onClick={onRemove}><ProtoIcon name="trash" /></button> : null}
    </div>
  </div>
}

export function FlowerCatalogSettings({ app, onChange }: { app: AppV2; onChange: (app: AppV2) => void }) {
  const flower = app.flower
  if (!flower) return null
  const categories = normalizeFlowerCatalogCategories(flower.catalogCategories)
  const save = (next: FlowerCatalogCategory[]) =>
    onChange({ ...app, flower: { ...flower, catalogCategories: next.map((category, sort) => ({ ...category, sort })) } })
  const patch = (index: number, change: Partial<FlowerCatalogCategory>) =>
    save(categories.map((category, at) => at === index ? { ...category, ...change } : category))
  const move = (index: number, delta: -1 | 1) => {
    const target = index + delta
    if (target < 0 || target >= categories.length) return
    const next = [...categories]
    ;[next[index], next[target]] = [next[target]!, next[index]!]
    save(next)
  }
  const add = () => {
    if (categories.length >= MAX_CATEGORIES) return
    save([...categories, { id: `cat_${Math.random().toString(36).slice(2, 8)}`, name: 'Новая категория', kind: 'goods', sort: categories.length, hidden: false }])
  }
  return <fieldset className={shell.rulesField} aria-label="Категории витрины">
    <h3>Категории витрины</h3>
    <p className={ui.hint}>Покупатель видит категории в этом порядке. Пустые и скрытые категории на витрине не показываются.</p>
    {categories.map((category, index) => <CategoryRow key={category.id} category={category} index={index} count={categories.length}
      onPatch={change => patch(index, change)} onMove={delta => move(index, delta)}
      onRemove={BUILTIN_IDS.has(category.id) || categories.length <= 1 ? undefined : () => save(categories.filter((_, at) => at !== index))} />)}
    <button type="button" className={styles.secondary} disabled={categories.length >= MAX_CATEGORIES} onClick={add}><ProtoIcon name="plus" />Добавить категорию</button>
    <p className={ui.hint}>{categories.length >= MAX_CATEGORIES ? `Достигнут предел — ${MAX_CATEGORIES} категорий.` : 'Букеты и Цветы можно переименовать или скрыть, удалять их не нужно.'}</p>
  </fieldset>
}
