'use client'

import { useState, type CSSProperties, type ReactNode } from 'react'
import { Avatar } from '@/components/ui/avatar'
import { AppIcon } from '@/components/ui/app-icon'
import { APP_MARK_KEYS, APP_MARK_LETTER } from '@tableapp/schema/app-marks'
import { APP_MARK_LABELS } from '@/lib/app-icon'
import { Badge } from '@/components/ui/badge'
import { Button, type ButtonVariant } from '@/components/ui/button'
import { Checkbox, RadioGroup, Switch } from '@/components/ui/choice'
import { Chip } from '@/components/ui/chip'
import { DataTable } from '@/components/ui/data-table'
import { DurationField } from '@/components/ui/duration-field'
import { EmptyState } from '@/components/ui/empty-state'
import { MetricStrip } from '@/components/ui/metric-strip'
import { TextField } from '@/components/ui/field'
import { builderV2BrandKitSamples } from '@/components/builder/v2/appearance'
import { formatMoney, formatMoneyOrZero } from '@/lib/money'
import { Modal } from '@/components/ui/modal'
import { DateField, DateRangeField, TimeField } from '@/components/ui/pickers'
import { Segmented } from '@/components/ui/segmented'
import { Select } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs } from '@/components/ui/tabs'
import { ToastDemoButton } from '@/components/ui/toast'
import { Tooltip } from '@/components/ui/tooltip'
import { StockAutomationPanel } from '@/components/stock-automation-panel'

const PEOPLE = [
  { id: 'olga', name: 'Ольга' },
  { id: 'anna', name: 'Анна Ким' },
  { id: 'igor', name: 'Игорь Лебедев' },
  { id: 'vera', name: 'Вера Л.' },
]

const BUTTON_ROLES: { variant: ButtonVariant; label: string; note: string }[] = [
  { variant: 'primary', label: 'Создать бронь', note: 'Основное действие в формах и модалках (синяя заливка).' },
  { variant: 'secondary', label: 'Отмена', note: 'Вторичное действие / отмена.' },
  { variant: 'ghost', label: 'Войти', note: 'Тихое действие в шапке и списках.' },
  { variant: 'danger', label: 'Удалить', note: 'Разрушающее действие.' },
  { variant: 'brand', label: 'Попробовать', note: 'Чёрная пилюля: только CTA лендинга и крупные CTA кабинета по макету.' },
]

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section style={{ display: 'grid', gap: 14 }}>
      <h2 style={{ margin: 0, fontSize: 18, fontWeight: 500, letterSpacing: '-0.02em' }}>{title}</h2>
      {children}
    </section>
  )
}

export function DesignKit() {
  const [name, setName] = useState('Анна Ким')
  const [master, setMaster] = useState('olga')
  const [notify, setNotify] = useState(true)
  const [menu, setMenu] = useState(true)
  const [tab, setTab] = useState('day')
  const [day, setDay] = useState('2026-11-24')
  const [from, setFrom] = useState('2026-11-26')
  const [to, setTo] = useState('2026-11-28')
  const [time, setTime] = useState('12:00')
  const [minutes, setMinutes] = useState(1440)
  const [open, setOpen] = useState(false)
  const [purpose, setPurpose] = useState('space')
  const [view, setView] = useState('list')
  const [chipOpen, setChipOpen] = useState(true)
  const [chipMine, setChipMine] = useState(false)
  return (
    <main style={{ maxWidth: 1040, margin: '0 auto', padding: '40px 20px 96px', display: 'grid', gap: 40, background: 'var(--sc-bg-page)', minHeight: '100dvh' }}>
      <header>
        <p style={{ margin: 0, color: 'var(--sc-text-3)', fontFamily: 'var(--font-scatta-mono)', fontSize: 12 }}>docs/design-system.md · /design-kit</p>
        <h1 style={{ margin: '8px 0 0', fontSize: 36, fontWeight: 500, letterSpacing: '-0.04em', fontStretch: '88%' }}>Живой макет компонентов</h1>
        <p style={{ margin: '10px 0 0', maxWidth: '52ch', color: 'var(--sc-text-3)', lineHeight: 1.45 }}>Все примитивы kit и их состояния. Dev/демо; в production маршрут отдаёт 404.</p>
      </header>

      <Section title="Кнопки">
        <p style={{ margin: 0, color: 'var(--sc-text-3)', fontSize: 13.5, lineHeight: 1.45 }}>
          Один радиус и высота на размер (`md` 42 / `sm` 36, радиус 10). Роль `brand` — исключение: чёрная пилюля для CTA лендинга и крупных CTA кабинета.
        </p>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', minWidth: 720, borderCollapse: 'collapse', fontSize: 13.5 }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left', padding: '8px 10px', color: 'var(--sc-text-3)', fontWeight: 500 }}>Роль</th>
                <th style={{ textAlign: 'left', padding: '8px 10px', color: 'var(--sc-text-3)', fontWeight: 500 }}>Default</th>
                <th style={{ textAlign: 'left', padding: '8px 10px', color: 'var(--sc-text-3)', fontWeight: 500 }}>Disabled</th>
                <th style={{ textAlign: 'left', padding: '8px 10px', color: 'var(--sc-text-3)', fontWeight: 500 }}>Loading</th>
              </tr>
            </thead>
            <tbody>
              {BUTTON_ROLES.map(role => (
                <tr key={role.variant}>
                  <td style={{ padding: '12px 10px', verticalAlign: 'middle', width: 160 }}>
                    <div style={{ fontWeight: 500 }}>{role.variant}</div>
                    <div style={{ color: 'var(--sc-text-3)', fontSize: 12, marginTop: 4, maxWidth: 180 }}>{role.note}</div>
                  </td>
                  <td style={{ padding: '12px 10px', verticalAlign: 'middle' }}><Button variant={role.variant}>{role.label}</Button></td>
                  <td style={{ padding: '12px 10px', verticalAlign: 'middle' }}><Button variant={role.variant} disabled>{role.label}</Button></td>
                  <td style={{ padding: '12px 10px', verticalAlign: 'middle' }}><Button variant={role.variant} loading>{role.label}</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <span style={{ color: 'var(--sc-text-3)', fontSize: 13 }}>sm:</span>
          <Button size="sm">Primary sm</Button>
          <Button size="sm" variant="secondary">Secondary sm</Button>
          <Button size="sm" variant="ghost">Ghost sm</Button>
          <Button size="sm" href="/">Ссылка</Button>
        </div>
      </Section>

      <Section title="Поля">
        <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', alignItems: 'start' }}>
          <TextField label="Клиент" value={name} onChange={event => setName(event.target.value)} />
          <TextField label="С ошибкой" value="" onChange={() => {}} error="Укажите клиента" />
          <Select label="Мастер" value={master} onValue={setMaster} options={PEOPLE.map(person => ({ value: person.id, label: person.name }))} />
          <DateField label="Дата" value={day} onValue={setDay} />
          <TimeField label="Время" value={time} onValue={setTime} />
          <DateRangeField label="Срок аренды" from={from} to={to} onChange={next => { setFrom(next.from); setTo(next.to) }} />
        </div>
        <div style={{ maxWidth: 360 }}>
          <DurationField label="Первый ответ" minutes={minutes} onMinutes={setMinutes} hint="1440 минут → 1 день." />
        </div>
      </Section>

      <Section title="Выбор">
        <div style={{ display: 'grid', gap: 10 }}>
          <p style={{ margin: 0, color: 'var(--sc-text-3)', fontSize: 13 }}>Checkbox — кастомный (`role="checkbox"`), не native. Состояния:</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'center' }}>
            <Checkbox label="Checked" checked={menu} onChecked={setMenu} />
            <Checkbox label="Unchecked" checked={false} onChecked={() => {}} />
            <Checkbox label="Disabled" checked={false} onChecked={() => {}} disabled />
            <Checkbox label="Focus" checked={true} onChecked={() => {}} demoFocus />
          </div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'flex-start' }}>
          <Switch label="Отправить подтверждение" checked={notify} onChecked={setNotify} />
          <Switch label="Тумблер off" checked={false} onChecked={() => {}} disabled />
        </div>
        <RadioGroup
          label="Тип входа"
          value={purpose}
          onValue={setPurpose}
          options={[
            { value: 'space', label: 'Своё пространство' },
            { value: 'app', label: 'Рабочее приложение' },
            { value: 'guest', label: 'Гость', disabled: true },
          ]}
        />
      </Section>

      <Section title="Чипы и сегменты">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <Chip pressed={chipOpen} onPressed={setChipOpen}>Все открытые</Chip>
          <Chip pressed={chipMine} onPressed={setChipMine} tone="info">Мои</Chip>
          <Chip tone="wait">Ждёт</Chip>
          <Chip tone="bad" disabled>Недоступно</Chip>
        </div>
        <Segmented
          label="Вид списка"
          value={view}
          onValue={setView}
          options={[
            { value: 'list', label: 'Список' },
            { value: 'board', label: 'Доска' },
            { value: 'calendar', label: 'Календарь', disabled: true },
          ]}
        />
        <Tabs label="Вид расписания" value={tab} onValue={setTab} options={[{ value: 'day', label: 'День' }, { value: 'week', label: 'Неделя' }, { value: 'month', label: 'Месяц' }]} />
      </Section>

      <Section title="Бейджи и аватары">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Badge tone="info">Подтверждена</Badge>
          <Badge tone="wait">Ждёт оплату</Badge>
          <Badge tone="ok">Выдана</Badge>
          <Badge tone="bad">Просрочена</Badge>
          <Badge>Прошла</Badge>
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          {PEOPLE.map(person => <Avatar key={person.id} id={person.id} size={40} label={person.name} />)}
        </div>
      </Section>

      <Section title="Деньги и форматы">
        <p style={{ margin: 0, fontFamily: 'var(--font-scatta-mono)', fontSize: 14 }}>
          {formatMoney(6150)} · zero {formatMoneyOrZero(0)} · empty {formatMoney(0)}
        </p>
      </Section>

      <Section title="Таблица">
        <p style={{ margin: 0, color: 'var(--sc-text-3)', fontSize: 13, lineHeight: 1.45 }}>
          ≥641px — таблица (при нехватке ширины горизонтальный скролл с видимым краем). ≤640px — список карточек, колонка «Сумма» не обрезается.
        </p>
        <DataTable
          caption="Записи на 24.11.2026"
          columns={[
            { key: 'who', label: 'Клиент' },
            { key: 'what', label: 'Услуга' },
            { key: 'when', label: 'Время', numeric: true },
            { key: 'sum', label: 'Сумма', numeric: true },
          ]}
          rows={[
            { who: 'Анна Ким', what: 'Керамика, группа', when: '24.11.2026, 12:00', sum: formatMoney(1800) },
            { who: 'Игорь Лебедев', what: 'Кофемашина, замена помпы', when: '24.11.2026, 14:00', sum: formatMoney(8900) },
          ]}
        />
      </Section>

      <Section title="EmptyState">
        <EmptyState
          title="Здесь пока пусто"
          hint="Одно предложение и одно действие — без декоративной карточки."
          action={<Button variant="secondary" size="sm">Добавить запись</Button>}
        />
      </Section>

      <Section title="MetricStrip">
        <p style={{ margin: 0, color: 'var(--sc-text-3)', fontSize: 13.5, lineHeight: 1.45 }}>
          Hairline KPI-ряд без карточек. Верх и вертикали — `--sc-border` (как линии блоков). Ячейки: 16px по вертикали, 20–24px слева у 2+/справа перед линией.
        </p>
        <MetricStrip
          label="Пример показателей"
          items={[
            { key: 'tables', label: 'Таблицы', value: '12' },
            { key: 'rows', label: 'Записи', value: '1 480' },
            { key: 'apps', label: 'Приложения', value: '3' },
          ]}
        />
        <MetricStrip
          label="Пример с акцентом"
          items={[
            { key: 'issue', label: 'Выдать', value: '2' },
            { key: 'return', label: 'Вернуть', value: '2' },
            { key: 'overdue', label: 'Просрочено', value: '1', bad: true },
          ]}
        />
      </Section>

      <Section title="Скелетон / тултип / тост / модалка">
        <div style={{ display: 'grid', gap: 10, maxWidth: 320 }}>
          <Skeleton height={18} width="70%" />
          <Skeleton height={14} width="100%" />
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <Skeleton shape="circle" width={40} height={40} />
            <Skeleton shape="pill" height={28} width={120} />
          </div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
          <Tooltip content="Копия ссылки для клиентов">
            <Button variant="secondary" size="sm">С тултипом</Button>
          </Tooltip>
          <ToastDemoButton />
          <Button onClick={() => setOpen(true)}>Открыть окно</Button>
        </div>
        <Modal
          title="Новая бронь"
          open={open}
          onClose={() => setOpen(false)}
          footer={(
            <>
              <Button variant="secondary" onClick={() => setOpen(false)}>Отмена</Button>
              <Button onClick={() => setOpen(false)}>Создать бронь</Button>
            </>
          )}
        >
          <p style={{ margin: 0 }}>Центрированная модалка kit. Дата {day.split('-').reverse().join('.')} в {time}.</p>
        </Modal>
      </Section>
      <Section title="Бренд клиента">
        <p style={{ margin: 0, color: 'var(--sc-text-2)', fontSize: 14, lineHeight: 1.5 }}>
          Клиент выбирает один цвет. От него выводятся кнопка, бейдж, ссылка и фокус; статусы и нейтрали не меняются.
          Крайние цвета ниже проверяют, что текст остаётся читаемым.
        </p>
        <div style={{ display: 'grid', gap: 12 }}>
          {builderV2BrandKitSamples().map(sample => (
            <div key={sample.label} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12 }}>
              <BrandPreview label={sample.label} vars={sample.vars} scheme="light" />
              <BrandPreview label={sample.label} vars={sample.vars} scheme="dark" />
            </div>
          ))}
        </div>
      </Section>
      <Section title="Иконки приложений и таблиц">
        <p style={{ margin: 0, color: 'var(--sc-text-2)', fontSize: 14, lineHeight: 1.5 }}>
          Собственный набор: линии на сетке 24, толщина 1.75, скруглённые концы. Фон — светлый оттенок бренда, знак — бренд-цвет.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 12 }}>
          <IconSetSheet scheme="light" />
          <IconSetSheet scheme="dark" />
        </div>
      </Section>

      <div id="stock-automation">
        <Section title="Автоматизация склада">
          <p style={{ margin: 0, color: 'var(--sc-text-3)', fontSize: 13.5, lineHeight: 1.45 }}>
            Панель `/apps/[id]/automations`: kit Select, TimeField и Button без native select/time.
          </p>
          <StockAutomationPanel
            appId="app_design_kit"
            itemTableId="tbl_items"
            columns={[{ id: 'fld_min', name: 'Минимальный остаток' }, { id: 'fld_qty', name: 'Остаток' }]}
            settings={{ minimumFieldId: 'fld_min', localTime: '09:00', timeZone: 'Europe/Moscow', nextRunAt: '02.12.2026, 09:00' }}
            taskTable={{ id: 'tbl_tasks', name: 'Задачи на закупку' }}
            runs={[
              { id: 'run_1', trigger: 'schedule', status: 'succeeded', time: '01.12.2026, 09:00', checked: 12, createdTasks: 2, attempts: 1, error: null },
              { id: 'run_2', trigger: 'manual', status: 'failed', time: '30.11.2026, 14:20', checked: 0, createdTasks: 0, attempts: 1, error: 'Нет соединения' },
            ]}
          />
        </Section>
      </div>
    </main>
  )
}

function IconSetSheet({ scheme }: { scheme: 'light' | 'dark' }) {
  return (
    <div
      data-brand-scope=""
      data-scheme={scheme}
      style={{
        colorScheme: scheme,
        display: 'grid',
        gap: 14,
        padding: 16,
        borderRadius: 12,
        border: '1px solid var(--sc-border)',
        background: 'var(--sc-bg-page)',
        color: 'var(--sc-text)',
      } as CSSProperties}
    >
      <span style={{ fontSize: 12, color: 'var(--sc-text-3)' }}>{scheme === 'light' ? 'светлая' : 'тёмная'}</span>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <AppIcon mark="shop" name="Магазин" size="sm" />
        <AppIcon mark="shop" name="Магазин" size="md" />
        <AppIcon mark="shop" name="Магазин" size="lg" />
        <AppIcon mark={APP_MARK_LETTER} name="Ромашка" size="md" />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(84px, 1fr))', gap: 10 }}>
        {APP_MARK_KEYS.map(mark => (
          <div key={mark} style={{ display: 'grid', justifyItems: 'center', gap: 6, fontSize: 12, textAlign: 'center', color: 'var(--sc-text-2)' }}>
            <AppIcon mark={mark} name={APP_MARK_LABELS[mark]} size="lg" />
            <span>{APP_MARK_LABELS[mark]}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function BrandPreview({ label, vars, scheme }: { label: string; vars: Record<string, string>; scheme: 'light' | 'dark' }) {
  return (
    <div
      data-brand-scope=""
      data-scheme={scheme}
      style={{
        ...vars,
        colorScheme: scheme,
        display: 'grid',
        gap: 12,
        padding: 16,
        borderRadius: 12,
        border: '1px solid var(--sc-border)',
        background: 'var(--sc-bg-page)',
        color: 'var(--sc-text)',
      } as CSSProperties}
    >
      <span style={{ fontSize: 12, color: 'var(--sc-text-3)' }}>{label} · {scheme === 'light' ? 'светлая' : 'тёмная'}</span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
        <button
          type="button"
          style={{
            padding: '8px 14px',
            border: 0,
            borderRadius: 8,
            background: 'var(--sc-accent)',
            color: 'var(--sc-on-accent)',
            font: 'inherit',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Записать
        </button>
        <a href="#brand-preview" style={{ color: 'var(--sc-accent-text)', fontWeight: 500 }}>Ссылка</a>
        <span style={{ padding: '2px 10px', borderRadius: 999, background: 'var(--sc-accent-soft)', color: 'var(--sc-accent-text)', fontSize: 13 }}>
          Бейдж
        </span>
        <span style={{ padding: '6px 10px', borderRadius: 8, boxShadow: 'var(--sc-focus-ring)', fontSize: 13 }}>Фокус</span>
      </div>
      <span style={{ fontSize: 12, color: 'var(--sc-success)' }}>Статус «успех» не зависит от бренда</span>
    </div>
  )
}
