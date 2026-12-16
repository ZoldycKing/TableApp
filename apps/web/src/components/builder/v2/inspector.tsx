'use client'
import {BuilderV2EnterSettings} from './enter-settings'
import {BuilderV2MediaSettings} from './media-settings'
import {BuilderV2IconPicker} from './appearance-settings'
import {BuilderV2ChartSettings} from './chart-settings'
import {BoardMoveSettings} from './board-move-settings'
import {CollectionActionSettings} from './collection-action-settings'
import { BuilderBusinessSettings } from './business-operation'
import { BuilderPaySettings } from './pay-block'
import { TeamCalendarSettings } from './team-calendar-settings'
import type { BuilderBusinessApp } from '@/lib/builder-v2-business-types'
import { useId, useState } from 'react'
import { appV2ListGroupFieldTypes, type AppV2, type AppV2Binding, type AppV2Node } from '@tableapp/schema/app-v2'
import type { BuilderV2Table } from '@/lib/builder-v2'
import { builderCatalogImageField, builderV2CardLayout, builderV2CatalogCollection, builderV2CatalogDefaults } from '@/lib/builder-v2-catalog'
import { ProtoIcon } from '../prototype/icons'
import styles from '../prototype/prototype.module.css'
import ui from './view.module.css'
import { Badge, Button, Checkbox, Select, TextField } from '@/components/ui'
import { SettingSwitch } from './setting-switch'
import { BuilderV2InputSettings } from './form-settings'
import { BuilderV2FormActionSettings } from './form-action-settings'
import { BuilderV2DeleteActionSettings } from './delete-action-settings'
import { BuilderV2SourceSettings } from './source-settings'
import { collectionCardScreen } from './collection-navigation'
import { NODE_KINDS, nodeContext, nodeDescendants, type BuilderV2SourcePatch } from './model'

function CatalogScreenSettings({ screen, table, onScreen }: {
  screen: AppV2['screens'][number]
  table?: BuilderV2Table
  onScreen: (patch: Partial<AppV2['screens'][number]>) => void
}) {
  if (!table?.fields.length) return null
  const catalog = screen.catalog
  const bindings = [
    ['titleFieldId', 'Название товара или услуги'],
    ['imageFieldId', 'Фото'],
    ['priceFieldId', 'Цена'],
    ['descriptionFieldId', 'Описание'],
  ] as const
  return <>
    <Select
      label="Вид карточки"
      value={catalog ? 'catalog' : 'default'}
      onValue={value => onScreen({ catalog: value === 'catalog' ? builderV2CatalogDefaults(table) : undefined })}
      options={[
        { value: 'default', label: 'Обычная запись' },
        { value: 'catalog', label: 'Товар или услуга' },
      ]}
    />
    {catalog && bindings.map(([key, label]) => (
      <Select
        key={key}
        label={label}
        value={catalog[key] ?? ''}
        onValue={value => onScreen({ catalog: { ...catalog, [key]: value || undefined } })}
        options={[
          ...(key !== 'titleFieldId' ? [{ value: '', label: 'Не показывать' }] : []),
          ...table.fields
            .filter(field => key !== 'imageFieldId' || builderCatalogImageField(field))
            .map(field => ({ value: field.id, label: field.name })),
        ]}
      />
    ))}
  </>
}

function ValueEditor({ value, table, screenTable, onChange,literalLabel='Текст' }: { value: AppV2Binding; table?: BuilderV2Table; screenTable?: BuilderV2Table; onChange: (value: AppV2Binding) => void;literalLabel?:string }) {
  const kindOptions = [
    { value: 'literal', label: literalLabel === 'Текст' ? 'Свой текст' : literalLabel.startsWith('Ссылки') ? 'Свои ссылки' : 'Своя ссылка' },
    ...(table ? [{ value: 'row', label: `Поле записи${screenTable && table.id !== screenTable.id ? ` в списке «${table.name}»` : ''}` }] : []),
    ...(screenTable && (screenTable.id !== table?.id || value.kind === 'screen_row') ? [{ value: 'screen_row', label: `Поле открытой карточки: ${screenTable.name}` }] : []),
    { value: 'user', label: 'Данные пользователя' },
    ...(!['literal', 'row', 'screen_row', 'user'].includes(value.kind) ? [{ value: value.kind, label: 'Настроенное значение' }] : []),
  ]
  return <>
    <Select
      label="Источник значения"
      value={value.kind}
      onValue={next => onChange(next === 'screen_row' && screenTable?.fields.length ? { kind: 'screen_row', fieldId: screenTable.fields[0]!.id } : next === 'user' ? { kind: 'user', property: 'name' } : next === 'row' && table?.fields.length ? { kind: 'row', fieldId: table.fields[0]!.id } : { kind: 'literal', value: '' })}
      options={kindOptions}
    />
    {value.kind === 'literal' ? <label>{literalLabel}<textarea rows={4} value={typeof value.value === 'object' ? JSON.stringify(value.value) : String(value.value ?? '')} onChange={event => onChange({ kind: 'literal', value: event.target.value })} /></label> : value.kind === 'row' || value.kind === 'screen_row' ? (
      <Select
        label="Поле"
        value={value.fieldId}
        onValue={fieldId => onChange({ kind: value.kind, fieldId })}
        options={(value.kind === 'screen_row' ? screenTable : table)?.fields.map(field => ({ value: field.id, label: field.name })) ?? []}
      />
    ) : value.kind === 'user' ? (
      <Select
        label="Что показать"
        value={value.property}
        onValue={property => onChange({ kind: 'user', property: property as 'id' | 'name' | 'email' | 'company' })}
        options={[
          { value: 'name', label: 'Имя' },
          { value: 'email', label: 'Почта' },
          { value: 'company', label: 'Организация' },
          { value: 'id', label: 'Идентификатор' },
        ]}
      />
    ) : <p className={ui.hint}>Значение связано с формой или действием.</p>}
  </>
}

export function BuilderV2Inspector({ app, screenId, selected, tables, businessApps = [], paymentsConnected = false, paymentsAvailable = false, onBack, onNode, onScreen, onHome, onMove, onDuplicate, onDelete, onPlace, onSource, onSourceSettings, onCard, onMoveScreen, onDeleteScreen, onFormAction, onOpenForm, onFormMode, onDeleteAction, onOpenAction, onFormWorkflow, onButtonAction, onButtonWorkflow,onItemAction,onItemWorkflow,onOpenItemAction,onBoardMove,onEnterConfigure,onEnterWorkflow,onOpenEnter,canOpenEnter }: {
  app: AppV2; screenId: string; selected?: AppV2Node; tables: readonly BuilderV2Table[]; businessApps?: readonly BuilderBusinessApp[]; paymentsConnected?: boolean; paymentsAvailable?: boolean; onBack?: () => void; onNode: (node: AppV2Node) => void; onScreen: (patch: Partial<AppV2['screens'][number]>) => void; onHome: () => void; onMove: (delta: number) => void; onDuplicate: () => void; onDelete: () => void; onPlace: (parentId: string | null) => void; onSource: (tableId: string) => void; onSourceSettings: (patch: BuilderV2SourcePatch) => void; onCard?: (screenId: string | null | 'create') => void; onMoveScreen: (delta: number) => void; onDeleteScreen: () => void; onFormAction?: (roles: string[] | null) => void; onOpenForm?: () => void; onFormMode?: (mode: 'create' | 'edit') => void; onDeleteAction?: (roles: string[] | null) => void; onOpenAction?: () => void; onFormWorkflow?: (flow: AppV2['workflows'][number]) => string | null; onButtonAction?: (roles: string[] | null) => void; onBoardMove?:(roles:string[]|null)=>void;onItemAction?:(roles:string[]|null)=>void;onOpenItemAction?:()=>void;onItemWorkflow?:(flow:AppV2['workflows'][number])=>string|null;onButtonWorkflow?: (flow: AppV2['workflows'][number]) => string | null;onEnterConfigure?:(roles:string[]|null)=>void;onEnterWorkflow?:(flow:AppV2['workflows'][number])=>string|null;onOpenEnter?:()=>void;canOpenEnter?:boolean
}) {
  const [tab, setTab] = useState<'element' | 'data'>('element'), panelId = useId()
  const screen = app.screens.find(screen => screen.id === screenId)!
  if (!selected) return <div className={styles.inspectorContent}><div className={styles.inspectorHeading}><span className={styles.elementMark}><ProtoIcon name={screen.icon} /></span><h2>{screen.name}</h2></div>
    <TextField label="Название экрана" value={screen.name} maxLength={120} onChange={event => onScreen({ name: event.target.value })} />
    <BuilderV2IconPicker label="Иконка" value={screen.icon} onChange={icon => onScreen({ icon })} />
    {!screen.contextTableId ? (
      <TextField
        label="Название в меню"
        value={screen.menuLabel ?? ''}
        placeholder={screen.name}
        maxLength={120}
        onChange={event => onScreen({ menuLabel: event.target.value })}
      />
    ) : null}
    <Select
      label="Тип экрана"
      value={screen.contextTableId ?? ''}
      onValue={value => onScreen({
        contextTableId: value || null,
        catalog: undefined,
        recordTitleFieldId: undefined,
        ...(value ? { navigation: false } : {}),
      })}
      options={[
        { value: '', label: 'Обычный экран' },
        ...tables.map(table => ({ value: table.id, label: `Карточка: ${table.name}` })),
      ]}
    />
    {screen.contextTableId && !screen.catalog ? (
      <Select
        label="Заголовок карточки"
        value={screen.recordTitleFieldId ?? ''}
        onValue={value => onScreen({ recordTitleFieldId: value || undefined })}
        options={[
          { value: '', label: 'Главная колонка таблицы' },
          ...(tables.find(table => table.id === screen.contextTableId)?.fields.map(field => ({ value: field.id, label: field.name })) ?? []),
        ]}
      />
    ) : null}
    {screen.contextTableId && <CatalogScreenSettings screen={screen} table={tables.find(table => table.id === screen.contextTableId)} onScreen={onScreen} />}
    {screen.contextTableId ? <p className={ui.hint}>Карточка открывается для выбранной записи из списка.</p> : <SettingSwitch label="Показывать в меню" checked={screen.navigation} onChange={navigation => onScreen({ navigation })} />}
    {app.homeScreenId === screen.id ? (
      <Badge tone="info">Стартовый</Badge>
    ) : !screen.contextTableId ? (
      <Button
        type="button"
        variant="secondary"
        size="sm"
        className="inline-flex w-full items-center justify-center gap-1.5"
        onClick={onHome}
      >
        <ProtoIcon name="home" size={16} />
        Сделать стартовым
      </Button>
    ) : null}
    {onEnterConfigure && onEnterWorkflow && onOpenEnter && <BuilderV2EnterSettings app={app} screenId={screenId} tables={tables} onConfigure={onEnterConfigure} onWorkflow={onEnterWorkflow} onOpen={onOpenEnter} canOpen={Boolean(canOpenEnter)} />}
    <div className={ui.screenActions}><button type="button" className={styles.iconButton} aria-label="Экран выше" onClick={() => onMoveScreen(-1)} disabled={app.screens[0]?.id === screen.id}><ProtoIcon name="up" /></button><button type="button" className={styles.iconButton} aria-label="Экран ниже" onClick={() => onMoveScreen(1)} disabled={app.screens.at(-1)?.id === screen.id}><ProtoIcon name="down" /></button><button type="button" className={styles.iconButton} aria-label="Удалить экран" onClick={onDeleteScreen} disabled={app.screens.length < 2}><ProtoIcon name="trash" /></button></div>
    <span className={ui.propertiesScrollPad} aria-hidden />
  </div>
  const source = 'sourceId' in selected ? app.sources.find(source => source.id === selected.sourceId) : undefined
  const sourceTable = tables.find(table => table.id === source?.tableId)
  const hasNumbers = sourceTable?.fields.some(field => ['number', 'count', 'formula', 'rollup'].includes(field.type)) ?? false
  const context = nodeContext(app, screenId, selected.id), rowTable = tables.find(table => table.id === context.rowTableId)
  const descendantIds = nodeDescendants(app, selected.id), screenIds = new Set(screen.rootIds.flatMap(id => [...nodeDescendants(app, id)]))
  const parent = app.nodes.find(node => ('childIds' in node ? node.childIds : node.type === 'collection' ? node.itemIds : []).includes(selected.id))
  const containers = app.nodes.filter(node => screenIds.has(node.id) && !descendantIds.has(node.id) && ('childIds' in node || node.type === 'collection'))
  return <div className={styles.inspectorContent}>
    {onBack ? <button type="button" className={styles.inspectorBack} onClick={onBack}><ProtoIcon name="back" size={16} />Экран</button> : null}
    <div className={styles.inspectorHeading}><span className={styles.elementMark}><ProtoIcon name={NODE_KINDS[selected.type][2]} /></span><h2>{selected.name || NODE_KINDS[selected.type][0]}</h2></div>
    {(selected.type === 'collection' || selected.type === 'metric' || selected.type==='chart') && <div className={ui.inspectorTabs} role="tablist" aria-label="Настройки элемента">{([['element', 'Элемент'], ['data', 'Данные']] as const).map(([id, title]) => <button type="button" key={id} role="tab" id={`${panelId}-${id}`} aria-selected={tab === id} aria-controls={`${panelId}-panel`} tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)} onKeyDown={event => { if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) { event.preventDefault(); const next = event.key === 'Home' ? 'element' : event.key === 'End' ? 'data' : tab === 'data' ? 'element' : 'data'; setTab(next); const buttons = event.currentTarget.parentElement?.querySelectorAll('button'); buttons?.[next === 'element' ? 0 : 1]?.focus() } }}>{title}</button>)}</div>}
    <div className={ui.inspectorPanel} role={selected.type === 'collection' || selected.type === 'metric' || selected.type==='chart' ? 'tabpanel' : undefined} id={`${panelId}-panel`} aria-labelledby={selected.type === 'collection' || selected.type === 'metric' || selected.type==='chart' ? `${panelId}-${tab}` : undefined}>
    {(tab === 'element' || selected.type !== 'collection' && selected.type !== 'metric'&&selected.type!=='chart') && <>
    {selected.type === 'button' ? <><TextField label="Надпись на кнопке" maxLength={100} value={selected.label} onChange={event => onNode({ ...selected, name: event.target.value, label: event.target.value })} />{onDeleteAction && onOpenAction ? <BuilderV2DeleteActionSettings app={app} node={selected} screenId={screenId} tables={tables} onConfigure={onDeleteAction} onConfigureChain={onButtonAction} onEditChain={onButtonWorkflow} onOpen={onOpenAction} onWorkflow={id => onNode({ ...selected, events: { press: id } })} /> : <Select label="Действие" value={selected.events.press ?? ''} onValue={value => onNode({ ...selected, events: { press: value || null } })} options={[{ value: '', label: 'Без действия' }, ...app.workflows.filter(flow => flow.input.rowTableId === context.rowTableId && flow.input.formId === context.formId && (flow.input.screenTableId??null)===(app.screens.find(screen=>screen.id===screenId)?.contextTableId??null)).map(flow => ({ value: flow.id, label: flow.name }))]} />}<Select label="Вид кнопки" value={selected.variant} onValue={value => onNode({ ...selected, variant: value as typeof selected.variant })} options={[{ value: 'primary', label: 'Основная' }, { value: 'secondary', label: 'Дополнительная' }, { value: 'danger', label: 'Важное действие' }]} /></> : selected.type !== 'heading' && selected.type !== 'text' && selected.type !== 'field' && selected.type !== 'input' && (
      <TextField
        label="Название"
        maxLength={120}
        value={selected.name}
        onChange={event => onNode({ ...selected, name: event.target.value })}
      />
    )}
    {'value' in selected && selected.type!=='gallery'&&selected.type!=='files'&& <ValueEditor literalLabel={selected.type==='video'?'Ссылка на видео':selected.type==='image'?'Ссылка на изображение':undefined} value={selected.value} table={rowTable} screenTable={tables.find(table => table.id === screen.contextTableId)} onChange={value => onNode({ ...selected, value, ...((selected.type === 'text' || selected.type === 'heading') && value.kind === 'literal' && typeof value.value === 'string' ? { name: value.value.slice(0, 120) } : {}) })} />}
    {selected.type === 'business' && <BuilderBusinessSettings node={selected} apps={businessApps} tableId={screen.contextTableId} onChange={onNode} />}
    {selected.type === 'pay' && (
      <BuilderPaySettings
        node={selected}
        table={rowTable}
        appId={app.id}
        paymentsConnected={paymentsConnected}
        paymentsAvailable={paymentsAvailable}
        onChange={onNode}
      />
    )}
    {selected.type === 'team_calendar' && <TeamCalendarSettings app={app} node={selected} tables={tables} onChange={onNode}/>}
    {selected.type === 'profile' && <>
      <fieldset><legend>Имя или название</legend><ValueEditor value={selected.title} table={rowTable} onChange={title => onNode({ ...selected, title })}/></fieldset>
      <Checkbox label="Показывать описание" checked={Boolean(selected.subtitle)} onChecked={checked => onNode({ ...selected, subtitle: checked ? { kind: 'literal', value: '' } : null })} />
      {selected.subtitle && <ValueEditor value={selected.subtitle} table={rowTable} onChange={subtitle => onNode({ ...selected, subtitle })}/>}
      <Select
        label="Фото из поля"
        value={selected.image && 'fieldId' in selected.image ? selected.image.fieldId : ''}
        onValue={value => onNode({ ...selected, image: value ? { kind: 'row', fieldId: value } : null })}
        options={[
          { value: '', label: 'Геометрический аватар' },
          ...(rowTable?.fields.filter(field => ['image', 'url'].includes(field.type)).map(field => ({ value: field.id, label: field.name })) ?? []),
        ]}
      />
      <p className={ui.hint}>Контакты</p>
      {selected.contacts.map((contact,index) => <fieldset key={index}><legend>Контакт {index + 1}</legend><label>Подпись<input value={contact.label} maxLength={80} onChange={event => onNode({ ...selected, contacts: selected.contacts.map((item,i) => i === index ? { ...item, label: event.target.value } : item) })}/></label><Select label="Вид" value={contact.kind} onValue={value => onNode({ ...selected, contacts: selected.contacts.map((item,i) => i === index ? { ...item, kind: value as typeof item.kind } : item) })} options={[{ value: 'phone', label: 'Телефон — можно позвонить' }, { value: 'email', label: 'Почта — можно написать' }, { value: 'text', label: 'Текст' }]} /><ValueEditor value={contact.value} table={rowTable} onChange={value => onNode({ ...selected, contacts: selected.contacts.map((item,i) => i === index ? { ...item, value } : item) })}/><button type="button" className={styles.textButton} onClick={() => onNode({ ...selected, contacts: selected.contacts.filter((_,i) => i !== index) })}>Убрать контакт</button></fieldset>)}
      {selected.contacts.length < 8 && <button type="button" className={styles.secondary} onClick={() => onNode({ ...selected, contacts: [...selected.contacts, { label: 'Контакт', kind: 'text', value: { kind: 'literal', value: '' } }] })}>Добавить контакт</button>}
      <p className={ui.hint}>Кнопки и показатели добавляйте внутрь профиля через «Добавить элемент».</p>
    </>}
    {selected.type === 'field' && <label>Подпись поля<input value={selected.label} onChange={event => onNode({ ...selected, label: event.target.value })} /></label>}
    {selected.type === 'heading' && <Select label="Размер" value={selected.size} onValue={value => onNode({ ...selected, size: value as typeof selected.size })} options={[{ value: 's', label: 'Небольшой' }, { value: 'm', label: 'Обычный' }, { value: 'l', label: 'Крупный' }]} />}
    {(selected.type==='gallery'||selected.type==='files')&&<BuilderV2MediaSettings node={selected} table={rowTable} screenTable={tables.find(table=>table.id===screen.contextTableId)} onChange={onNode}/>}
    {selected.type === 'image' && <label>Описание изображения<input value={selected.alt} onChange={event => onNode({ ...selected, alt: event.target.value })} /></label>}
    {selected.type === 'collection' && <><Select label="Внешний вид" value={selected.layout} onValue={value => {
      const layout = value as typeof selected.layout
      const catalog = layout === 'catalog' && sourceTable && builderV2CatalogDefaults(sourceTable)
      if (catalog) { onNode(builderV2CatalogCollection(selected, catalog)); return }
      onNode({...selected,layout,recordGroup:layout==='list'?selected.recordGroup:undefined,listGroupFieldId:layout==='calendar'||layout==='kanban'||layout==='timeline'||layout==='history'?undefined:selected.listGroupFieldId,dateFieldId:layout==='calendar'||layout==='timeline'||layout==='history'?sourceTable?.fields.find(field=>['date','datetime'].includes(field.type))?.id:undefined,groupFieldId:layout==='kanban'?sourceTable?.fields.find(field=>field.type==='single_select')?.id:undefined,kanbanMoveRoleIds:undefined})
    }} options={[
      { value: 'list', label: 'Список' },
      { value: 'cards', label: 'Сетка карточек' },
      { value: 'tiles', label: 'Квадратные плитки' },
      ...(sourceTable?.fields.length ? [{ value: 'catalog', label: 'Витрина' }] : []),
      { value: 'table', label: 'Таблица' },
      ...(sourceTable?.fields.some(field => ['date', 'datetime'].includes(field.type)) ? [{ value: 'history', label: 'История' }, { value: 'timeline', label: 'Лента по дате' }, { value: 'calendar', label: 'Календарь' }] : []),
      ...(sourceTable?.fields.some(field => field.type === 'single_select') ? [{ value: 'kanban', label: 'Канбан' }] : []),
    ]} />
    {selected.layout !== 'calendar' && selected.layout !== 'kanban' && selected.layout !== 'timeline' && <Select label="Группировать по" value={selected.listGroupFieldId ?? ''} onValue={value => onNode({ ...selected, listGroupFieldId: value || undefined })} options={[{ value: '', label: 'Без группировки' }, ...(sourceTable?.fields.filter(field => appV2ListGroupFieldTypes.has(field.type)).map(field => ({ value: field.id, label: field.name })) ?? [])]} />}
    {(selected.layout === 'calendar' || selected.layout === 'timeline' || selected.layout === 'history') && <Select label={selected.layout === 'timeline' ? 'Дата на оси' : 'Дата записи'} value={selected.dateFieldId ?? ''} onValue={value => onNode({ ...selected, dateFieldId: value })} options={sourceTable?.fields.filter(field => ['date', 'datetime'].includes(field.type)).map(field => ({ value: field.id, label: field.name })) ?? []} />}
    {selected.layout === 'kanban' && <Select label="Статус для колонок" value={selected.groupFieldId ?? ''} onValue={value => onNode({ ...selected, groupFieldId: value, kanbanMoveRoleIds: undefined })} options={sourceTable?.fields.filter(field => field.type === 'single_select').map(field => ({ value: field.id, label: field.name })) ?? []} />}
    {selected.layout==='kanban'&&onBoardMove&&<BoardMoveSettings app={app} node={selected} onChange={onBoardMove}/>}
    {selected.layout !== 'catalog' && !sourceTable?.fields.some(field=>['date','datetime'].includes(field.type))&&<p className={ui.hint}>Для календаря или ленты добавьте в таблицу поле даты.</p>}
    {selected.layout !== 'catalog' && !sourceTable?.fields.some(field=>field.type==='single_select')&&<p className={ui.hint}>Для канбана добавьте поле с выбором одного варианта, например «Статус».</p>}
    <Select label={selected.layout === 'catalog' ? 'Название на карточке' : selected.layout === 'timeline' ? 'Текст записи' : 'Главное поле'} value={selected.titleFieldId} onValue={value => onNode({ ...selected, titleFieldId: value })} options={sourceTable?.fields.map(field => ({ value: field.id, label: field.name })) ?? []} />
    <Select label={selected.layout === 'catalog' ? 'Подпись под названием' : selected.layout === 'timeline' ? 'Метаданные записи' : 'Дополнительное поле'} value={selected.subtitleFieldId ?? ''} onValue={value => onNode({ ...selected, subtitleFieldId: value || null })} options={[{ value: '', label: 'Не показывать' }, ...(sourceTable?.fields.map(field => ({ value: field.id, label: field.name })) ?? [])]} />
    </>}
    {selected.type === 'collection' && builderV2CardLayout(selected.layout) && !selected.itemIds.length && <>
      <Select
        label="Фото карточки"
        value={selected.cardImageFieldId ?? ''}
        onValue={value => onNode({ ...selected, cardImageFieldId: value || undefined })}
        options={[
          { value: '', label: 'Без фото' },
          ...(sourceTable?.fields.filter(field => ['image', 'url'].includes(field.type)).map(field => ({ value: field.id, label: field.name })) ?? []),
        ]}
      />
      {!sourceTable?.fields.some(field => ['image', 'url'].includes(field.type)) && <p className={ui.hint}>Чтобы показать фото, добавьте в исходную таблицу колонку с изображениями или ссылками на них.</p>}
      <Select
        label={selected.layout === 'catalog' ? 'Цена' : 'Значение внизу карточки'}
        value={selected.cardDetailFieldId ?? ''}
        onValue={value => onNode({ ...selected, cardDetailFieldId: value || undefined })}
        options={[
          { value: '', label: 'Не показывать' },
          ...(sourceTable?.fields.filter(field => !['image', 'attachment'].includes(field.type)).map(field => ({ value: field.id, label: field.name })) ?? []),
        ]}
      />
    </>}
    {selected.type==='collection'&&onCard&&<CollectionActionSettings app={app} node={selected} tables={tables} onCard={onCard} onConfigure={onItemAction} onWorkflow={onItemWorkflow} onOpen={onOpenItemAction}/>}
    {selected.type==='video'&&<><label>Подпись<input maxLength={200} value={selected.caption} onChange={event=>onNode({...selected,caption:event.target.value})}/></label><p className={ui.hint}>Прямая ссылка на видео MP4 или WebM. Ссылка на страницу видеосервиса не подойдёт. Видео запускает сам пользователь.</p></>}
    {selected.type==='chart'&&<BuilderV2ChartSettings node={selected} table={sourceTable} onChange={onNode}/>}
    {selected.type === 'metric' && <><Select label="Что посчитать" value={selected.operation} onValue={value => { const operation = value as typeof selected.operation; onNode({ ...selected, operation, fieldId: operation === 'count' ? null : sourceTable?.fields.find(field => ['number', 'count', 'formula', 'rollup'].includes(field.type))?.id ?? null }) }} options={[{ value: 'count', label: 'Количество записей' }, ...(hasNumbers ? [{ value: 'sum', label: 'Сумма' }, { value: 'avg', label: 'Среднее' }, { value: 'min', label: 'Минимум' }, { value: 'max', label: 'Максимум' }] : [])]} />{selected.operation !== 'count' && <Select label="Поле расчёта" value={selected.fieldId ?? ''} onValue={value => onNode({ ...selected, fieldId: value })} options={[{ value: '', label: 'Выберите числовое поле' }, ...(sourceTable?.fields.filter(field => ['number', 'count', 'formula', 'rollup'].includes(field.type)).map(field => ({ value: field.id, label: field.name })) ?? [])]} />}</>}
    {selected.type === 'collection' && selected.layout === 'history' && <>
      <Select label="Статус события" value={selected.statusFieldId ?? ''} onValue={value => onNode({ ...selected, statusFieldId: value || undefined })} options={[{ value: '', label: 'Не показывать' }, ...(sourceTable?.fields.filter(field => field.type === 'single_select').map(field => ({ value: field.id, label: field.name })) ?? [])]} />
      <Select label="Заметка события" value={selected.historyNoteFieldId ?? ''} onValue={value => onNode({ ...selected, historyNoteFieldId: value || undefined })} options={[{ value: '', label: 'Не показывать' }, ...(sourceTable?.fields.filter(field => ['text', 'long_text'].includes(field.type)).map(field => ({ value: field.id, label: field.name })) ?? [])]} />
      <Select label="Сумма или показатель" value={selected.cardDetailFieldId ?? ''} onValue={value => onNode({ ...selected, cardDetailFieldId: value || undefined })} options={[{ value: '', label: 'Не показывать' }, ...(sourceTable?.fields.map(field => ({ value: field.id, label: field.name })) ?? [])]} />
    </>}
    {selected.type === 'metric' && <Select label="Формат числа" value={selected.format ?? 'number'} onValue={value => onNode({ ...selected, format: value as 'number' | 'currency' })} options={[{ value: 'number', label: 'Число' }, { value: 'currency', label: 'Рубли' }]} />}
    {selected.type === 'columns' && <Select label="Колонок на компьютере" value={String(selected.columns)} onValue={value => onNode({ ...selected, columns: Number(value) })} options={[1, 2, 3, 4].map(value => ({ value: String(value), label: String(value) }))} />}
    {selected.type === 'group' && <Select label="Оформление" value={selected.appearance} onValue={value => onNode({ ...selected, appearance: value as typeof selected.appearance })} options={[{ value: 'plain', label: 'Без оформления' }, { value: 'card', label: 'Карточка' }]} />}
    {selected.type === 'form' && <><Badge tone="neutral">Таблица: {tables.find(table => table.id === selected.tableId)?.name ?? 'Недоступна'}</Badge><Select label="Что делает форма" value={selected.mode} onValue={value => { const mode = value as 'create' | 'edit'; if (mode === 'edit' && (context.rowTableId !== selected.tableId || screen.contextTableId !== selected.tableId)) return; onFormMode ? onFormMode(mode) : onNode({ ...selected, mode }) }} options={[{ value: 'create', label: 'Добавляет запись' }, ...((context.rowTableId === selected.tableId && screen.contextTableId === selected.tableId) || selected.mode === 'edit' ? [{ value: 'edit', label: 'Изменяет открытую запись' }] : [])]} /><TextField label="Надпись на кнопке" maxLength={100} value={selected.submitLabel ?? 'Сохранить'} onChange={event => onNode({ ...selected, submitLabel: event.target.value || 'Сохранить' })} /></>}
    {selected.type === 'form' && onFormAction && onOpenForm && <BuilderV2FormActionSettings app={app} form={selected} tables={tables} onWorkflow={onFormWorkflow} onConfigure={onFormAction} onOpen={onOpenForm} />}
    {selected.type === 'input' && <><TextField label="Подпись поля" value={selected.label} onChange={event => onNode({ ...selected, label: event.target.value, name: event.target.value })} /><Checkbox label="Обязательное поле" checked={selected.required} onChecked={required => onNode({ ...selected, required })} /><BuilderV2InputSettings app={app} input={selected} screenId={screenId} tables={tables} onChange={onNode} /></>}
    <Select
      label="Расположение"
      value={parent?.id ?? ''}
      onValue={value => onPlace(value || null)}
      options={[
        { value: '', label: 'На экране' },
        ...containers.map(node => ({ value: node.id, label: node.name || NODE_KINDS[node.type][0] })),
      ]}
    />
    </>}
    {tab === 'data' && (selected.type === 'collection' || selected.type === 'metric' || selected.type==='chart') && <>
    {(selected.type === 'metric' || selected.type === 'collection' || selected.type === 'chart') && <Select label="Таблица" value={source?.tableId ?? ''} onValue={onSource} options={[{ value: '', label: 'Выберите таблицу' }, ...tables.map(table => ({ value: table.id, label: table.name }))]} />}
    {source && sourceTable && (selected.type === 'collection' || selected.type === 'metric' || selected.type==='chart') && <BuilderV2SourceSettings source={source} table={sourceTable} metric={selected.type === 'metric'||selected.type==='chart'} screenTable={tables.find(table => table.id === screen.contextTableId)} onChange={onSourceSettings} />}
    {selected.type === 'collection' && selected.layout === 'list' && sourceTable && <>
      <Select
        label="Один пункт на значение"
        value={selected.recordGroup?.fieldId ?? ''}
        onValue={value => onNode({ ...selected, recordGroup: value ? { ...selected.recordGroup, fieldId: value } : undefined })}
        options={[{ value: '', label: 'Показывать каждую строку' }, ...sourceTable.fields.filter(field => ['text', 'number', 'single_select'].includes(field.type)).map(field => ({ value: field.id, label: field.name }))]}
      />
      {selected.recordGroup && <><p className={ui.hint}>Например, позиции с одним номером заказа появятся в списке одним пунктом.</p>
        <Select
          label="Сумма по позициям"
          value={selected.recordGroup.amountFieldId ?? ''}
          onValue={value => onNode({ ...selected, recordGroup: { ...selected.recordGroup!, amountFieldId: value || undefined } })}
          options={[{ value: '', label: 'Без суммы' }, ...sourceTable.fields.filter(field => ['number', 'count', 'rollup', 'formula'].includes(field.type)).map(field => ({ value: field.id, label: field.name }))]}
        /></>}
    </>}
    </>}
    </div>
    <div className={styles.elementActions}><div><button type="button" className={styles.iconButton} aria-label="Переместить выше" onClick={() => onMove(-1)}><ProtoIcon name="up" /></button><button type="button" className={styles.iconButton} aria-label="Переместить ниже" onClick={() => onMove(1)}><ProtoIcon name="down" /></button></div><button type="button" className={styles.iconButton} aria-label="Дублировать элемент" onClick={onDuplicate}><ProtoIcon name="copy" /></button><button type="button" className={styles.iconButton} aria-label="Удалить элемент" onClick={onDelete}><ProtoIcon name="trash" /></button></div>
    <span className={ui.propertiesScrollPad} aria-hidden />
  </div>
}
