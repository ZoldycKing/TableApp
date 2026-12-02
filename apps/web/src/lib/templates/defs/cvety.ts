import type { TemplateDef } from '../types'
import { inDays } from '../types'

/**
 * Цветочный магазин (PR1): номенклатура, партии, журнал движений и многострочная приёмка.
 *
 * Инварианты на все следующие PR (пока в подсказках, без полной логики продажи):
 * — у каждого букета обязателен состав (стебли + кол-во, опционально замены);
 *   флорист видит рецепт в карточке заказа, клиент — читаемый состав на витрине
 *   («7 роз, 3 эвкалипта, крафт») без себестоимости; цена и списание — из состава;
 * — списание со склада при статусе «Собирается» (не при доставке); отмена до
 *   доставки возвращает остаток;
 * — расход партий по FIFO (сначала старейшая открытая), чтобы свежесть и себестоимость
 *   в отчётах были честными;
 * — витрина с фото — в базе продукта; онлайн-оплата — отдельный платный модуль позже;
 * — демо без чужих фото: нейтральные/свои ассеты.
 *
 * Остаток позиции в PR1 = сумма remaining по партиям (партии меняются движениями).
 * Возраст и свежесть денормализованы (дата старейшей партии + формула / выбор).
 * Пороги (настраиваются в app.flower): цветок ≤7 / 8–14 / ≥15; зелень ≤5 / 6–10 / ≥11; упаковка без свежести.
 * PR2: списание с FIFO по партиям, журнал списаний, баннер «пора списать» на складе.
 */
export const cvety: TemplateDef = {
  id: 'cvety',
  name: 'Цветочный магазин',
  tagline: 'Склад цветка, приёмка и списание партий: остатки, свежесть и движение',
  audience: 'Небольшой цветочный магазин: владелец и сотрудники на смене',
  emoji: '🌸',
  kin: ['sklad', 'zakazy', 'katalog'],
  gives: [
    'Склад цветка: номенклатура с остатком из партий и пометкой свежести',
    'Многострочная приёмка и списание с FIFO по старейшим партиям',
    'Журнал списаний с причинами и суммой потерь в ₽',
  ],
  limits: [
    'Продажа букетов, витрина с фото и списание при «Собирается» — в следующих PR',
    'Состав букета и возврат при отмене пока в подсказках; онлайн-оплата — платный модуль позже',
  ],
  appTable: 'items',
  appName: 'Цветочный магазин',
  tables: [
    {
      key: 'items',
      name: 'Номенклатура',
      icon: 'tag',
      primary: 'name',
      fields: [
        {
          key: 'name',
          name: 'Наименование',
          type: 'text',
          help: 'Как позицию называют в магазине: «Роза красная 60 см», «Эвкалипт», «Лента атласная».',
        },
        {
          key: 'type',
          name: 'Тип',
          type: 'single_select',
          choices: [
            { name: 'Цветок', color: 'pink' },
            { name: 'Зелень', color: 'green' },
            { name: 'Упаковка', color: 'teal' },
          ],
          help: 'Цветок / зелень / упаковка. Цветок и зелень стареют; упаковка — расходник без срока свежести.',
        },
        {
          key: 'cost',
          name: 'Себестоимость',
          type: 'number',
          options: { format: 'currency', precision: 2, currency: 'RUB' },
          help: 'Себестоимость за стебель (или единицу упаковки) в ₽. Ориентир для калькуляции букета; позже можно считать из партий.',
        },
        {
          key: 'batches',
          name: 'Партии',
          type: 'relation',
          relationTable: 'batches',
          allowMultiple: true,
          help: 'Открытые и закрытые партии этой позиции. Остаток = сумма remaining; партии меняются движениями.',
        },
        {
          key: 'stock',
          name: 'Остаток',
          type: 'rollup',
          through: 'batches',
          target: 'remaining',
          fn: 'sum',
          help: 'Сумма остатков по партиям (партии пополняет приёмка / движения). Вручную не правится.',
        },
        {
          key: 'oldestAt',
          name: 'Старейшая партия',
          type: 'date',
          options: { dateFormat: 'ru' },
          help: 'Дата приёмки старейшей открытой партии. Нужна для возраста и FIFO; при полном учёте будет обновляться автоматически.',
        },
        {
          key: 'ageDays',
          name: 'Возраст, дн.',
          type: 'formula',
          expression: 'DATEDIFF({Старейшая партия}, TODAY(), "дни")',
          help: 'Сколько дней прошло с даты старейшей открытой партии. Для цветка и зелени влияет на свежесть.',
        },
        {
          key: 'freshness',
          name: 'Свежесть',
          type: 'single_select',
          choices: [
            { name: 'Свежий', color: 'green' },
            { name: 'Скоро продать', color: 'orange' },
            { name: 'Списать', color: 'red' },
          ],
          help: 'Свежий / Скоро продать / Списать — по возрасту. Упаковка без бейджа. Позже: списание в букет при «Собирается», расход партий по FIFO.',
        },
        {
          key: 'line',
          name: 'Строка списка',
          type: 'text',
          help: 'Подпись для списка склада: остаток · тип · себестоимость/стебель · возраст. В PR1 задана в примерах.',
        },
      ],
      views: [
        { name: 'Весь склад', type: 'grid', hiddenFields: ['batches', 'line'] },
        { name: 'Списать', type: 'grid', filter: { field: 'freshness', op: 'is', value: 'Списать' }, hiddenFields: ['batches', 'line'] },
      ],
      rows: [
        {
          key: 'i1',
          values: {
            name: 'Роза красная, 60 см',
            type: 'Цветок',
            cost: 85,
            oldestAt: inDays(-5),
            freshness: 'Свежий',
            line: '90 шт · Цветок · 85 ₽ · 5 дн.',
            batches: { rowKeys: ['b1', 'b1b'] },
          },
        },
        {
          key: 'i2',
          values: {
            name: 'Хризантема белая',
            type: 'Цветок',
            cost: 45,
            oldestAt: inDays(-10),
            freshness: 'Скоро продать',
            line: '35 шт · Цветок · 45 ₽ · 10 дн.',
            batches: { rowKeys: ['b2'] },
          },
        },
        {
          key: 'i3',
          values: {
            name: 'Тюльпан розовый',
            type: 'Цветок',
            cost: 55,
            oldestAt: inDays(-16),
            freshness: 'Списать',
            line: '13 шт · Цветок · 55 ₽ · 16 дн.',
            batches: { rowKeys: ['b3'] },
          },
        },
        {
          key: 'i4',
          values: {
            name: 'Эвкалипт',
            type: 'Зелень',
            cost: 30,
            oldestAt: inDays(-4),
            freshness: 'Свежий',
            line: '22 шт · Зелень · 30 ₽ · 4 дн.',
            batches: { rowKeys: ['b4'] },
          },
        },
        {
          key: 'i5',
          values: {
            name: 'Лента атласная бордо',
            type: 'Упаковка',
            cost: 12,
            oldestAt: inDays(-20),
            line: '74 шт · Упаковка · 12 ₽',
            batches: { rowKeys: ['b5'] },
          },
        },
        {
          key: 'i6',
          values: {
            name: 'Бумага крафт',
            type: 'Упаковка',
            cost: 18,
            oldestAt: inDays(-10),
            line: '31 шт · Упаковка · 18 ₽',
            batches: { rowKeys: ['b6'] },
          },
        },
      ],
    },
    {
      key: 'batches',
      name: 'Партии',
      icon: 'box',
      primary: 'name',
      fields: [
        {
          key: 'name',
          name: 'Партия',
          type: 'text',
          help: 'Короткое имя партии, например «Роза · 24.11». При приёмке можно оставить «Партия».',
        },
        {
          key: 'item',
          name: 'Позиция',
          type: 'relation',
          relationTable: 'items',
          allowMultiple: false,
          help: 'Номенклатура, на которую приходуем стебли или упаковку.',
        },
        {
          key: 'qty',
          name: 'Количество',
          type: 'number',
          options: { format: 'plain', precision: 0 },
          help: 'Сколько единиц приняли в этой партии.',
        },
        {
          key: 'remaining',
          name: 'Остаток партии',
          type: 'number',
          options: { format: 'plain', precision: 0 },
          help: 'Сколько ещё не списано. При приёмке равно количеству; расход по FIFO уменьшает сначала старые партии.',
        },
        {
          key: 'purchasePrice',
          name: 'Закупочная цена',
          type: 'number',
          options: { format: 'currency', precision: 2, currency: 'RUB' },
          help: 'Цена за единицу в этой поставке, ₽.',
        },
        {
          key: 'total',
          name: 'Сумма',
          type: 'formula',
          expression: '{Количество} * {Закупочная цена}',
          help: 'Количество × закупочная цена этой партии.',
        },
        {
          key: 'receivedAt',
          name: 'Дата приёмки',
          type: 'date',
          options: { dateFormat: 'ru', defaultToday: true },
          help: 'Когда партия пришла на склад (формат дд.мм.гггг). От неё считаются возраст и порядок FIFO.',
        },
        {
          key: 'supplier',
          name: 'Поставщик',
          type: 'text',
          help: 'Опционально: кто привёз партию, например «ФлораОпт». Не обязателен для сохранения приёмки.',
        },
        {
          key: 'note',
          name: 'Комментарий',
          type: 'text',
          help: 'Накладная или заметка к поставке. Копируется в журнал движений при приёмке.',
        },
      ],
      views: [{ name: 'Все партии', type: 'grid' }],
      rows: [
        // ~27.11.2026 при «сегодня» 2026-12-02 → inDays(-5)
        { key: 'b1', values: { name: 'Роза · 27.11', item: { rowKey: 'i1' }, qty: 80, remaining: 50, purchasePrice: 82, receivedAt: inDays(-5), supplier: 'ФлораОпт', note: 'Накладная ЦВ-2711' } },
        { key: 'b1b', values: { name: 'Роза · 30.11', item: { rowKey: 'i1' }, qty: 40, remaining: 40, purchasePrice: 88, receivedAt: inDays(-2), supplier: 'ФлораОпт', note: 'Довоз' } },
        { key: 'b2', values: { name: 'Хризантема · 22.11', item: { rowKey: 'i2' }, qty: 60, remaining: 35, purchasePrice: 42, receivedAt: inDays(-10), supplier: 'ЦветыЮг' } },
        { key: 'b3', values: { name: 'Тюльпан · 16.11', item: { rowKey: 'i3' }, qty: 50, remaining: 13, purchasePrice: 52, receivedAt: inDays(-16), supplier: 'ЦветыЮг', note: 'Партия с опта' } },
        { key: 'b4', values: { name: 'Эвкалипт · 28.11', item: { rowKey: 'i4' }, qty: 30, remaining: 22, purchasePrice: 28, receivedAt: inDays(-4), supplier: 'ФлораОпт' } },
        { key: 'b5', values: { name: 'Лента · 12.11', item: { rowKey: 'i5' }, qty: 100, remaining: 74, purchasePrice: 12, receivedAt: inDays(-20), supplier: 'Упаковка+', note: 'Рулоны' } },
        { key: 'b6', values: { name: 'Крафт · 22.11', item: { rowKey: 'i6' }, qty: 40, remaining: 31, purchasePrice: 18, receivedAt: inDays(-10), supplier: 'Упаковка+' } },
      ],
    },
    {
      key: 'movements',
      name: 'Движения',
      icon: 'truck',
      primary: 'name',
      fields: [
        {
          key: 'name',
          name: 'Операция',
          type: 'text',
          help: 'Кратко: вид операции и позиция, например «Приход · Роза красная».',
        },
        {
          key: 'kind',
          name: 'Вид',
          type: 'single_select',
          choices: [
            { name: 'Приход', color: 'green' },
            { name: 'Списание', color: 'red' },
            { name: 'Продажа', color: 'blue' },
            { name: 'Возврат', color: 'teal' },
          ],
          help: 'Приход увеличивает партию. Списание и продажа — со знаком минус; полный FIFO и букеты — в следующих этапах.',
        },
        {
          key: 'item',
          name: 'Позиция',
          type: 'relation',
          relationTable: 'items',
          allowMultiple: false,
          help: 'Номенклатура, по которой меняется остаток.',
        },
        {
          key: 'batch',
          name: 'Партия',
          type: 'relation',
          relationTable: 'batches',
          allowMultiple: false,
          help: 'Партия, с которой связано движение. При приёмке — только что созданная партия.',
        },
        {
          key: 'qty',
          name: 'Количество',
          type: 'number',
          options: { format: 'plain', precision: 0 },
          help: 'Приход — положительное, списание/продажа — отрицательное. Знак задаёт смысл операции.',
        },
        {
          key: 'date',
          name: 'Дата',
          type: 'date',
          options: { dateFormat: 'ru', defaultToday: true },
          help: 'Когда зафиксировали движение.',
        },
        {
          key: 'note',
          name: 'Комментарий',
          type: 'text',
          help: 'Накладная поставщика или заметка смены.',
        },
        {
          key: 'reason',
          name: 'Причина',
          type: 'single_select',
          choices: [
            { name: 'Увял', color: 'orange' },
            { name: 'Брак', color: 'red' },
            { name: 'Витрина', color: 'purple' },
            { name: 'Прочее', color: 'gray' },
          ],
          help: 'Причина списания: Увял / Брак / Витрина / Прочее. Для «Прочее» укажите комментарий.',
        },
        {
          key: 'cost',
          name: 'Сумма потерь',
          type: 'number',
          options: { format: 'currency', precision: 2, currency: 'RUB' },
          help: 'Себестоимость списанных единиц (кол-во × цена партии). Заполняет сервер при списании.',
        },
        {
          key: 'author',
          name: 'Кто списал',
          type: 'text',
          help: 'Сотрудник, оформивший списание. Заполняет сервер.',
        },
      ],
      views: [{ name: 'Вся история', type: 'grid' }],
      rows: [
        { key: 'm1', values: { name: 'Приход · Роза красная, 60 см', kind: 'Приход', item: { rowKey: 'i1' }, batch: { rowKey: 'b1' }, qty: 80, date: inDays(-5), note: 'Накладная ЦВ-2711' } },
        { key: 'm1b', values: { name: 'Продажа · Роза красная, 60 см', kind: 'Продажа', item: { rowKey: 'i1' }, batch: { rowKey: 'b1' }, qty: -30, date: inDays(-3), note: 'Букеты выходного дня' } },
        { key: 'm1c', values: { name: 'Приход · Роза красная, 60 см', kind: 'Приход', item: { rowKey: 'i1' }, batch: { rowKey: 'b1b' }, qty: 40, date: inDays(-2), note: 'Довоз «ФлораОпт»' } },
        { key: 'm2', values: { name: 'Приход · Хризантема белая', kind: 'Приход', item: { rowKey: 'i2' }, batch: { rowKey: 'b2' }, qty: 60, date: inDays(-10), note: '' } },
        { key: 'm2b', values: { name: 'Списание · Хризантема белая', kind: 'Списание', item: { rowKey: 'i2' }, batch: { rowKey: 'b2' }, qty: -25, date: inDays(-2), note: '', reason: 'Увял', cost: 1050, author: 'owner@example.com' } },
        { key: 'm3', values: { name: 'Приход · Тюльпан розовый', kind: 'Приход', item: { rowKey: 'i3' }, batch: { rowKey: 'b3' }, qty: 50, date: inDays(-16), note: 'Партия с опта' } },
        { key: 'm3b', values: { name: 'Продажа · Тюльпан розовый', kind: 'Продажа', item: { rowKey: 'i3' }, batch: { rowKey: 'b3' }, qty: -32, date: inDays(-6), note: 'Витрина' } },
        { key: 'm3c', values: { name: 'Списание · Тюльпан розовый', kind: 'Списание', item: { rowKey: 'i3' }, batch: { rowKey: 'b3' }, qty: -5, date: inDays(-1), note: 'Витрина перестояла', reason: 'Витрина', cost: 260, author: 'staff@example.com' } },
        { key: 'm4', values: { name: 'Приход · Эвкалипт', kind: 'Приход', item: { rowKey: 'i4' }, batch: { rowKey: 'b4' }, qty: 30, date: inDays(-4), note: '' } },
        { key: 'm4b', values: { name: 'Продажа · Эвкалипт', kind: 'Продажа', item: { rowKey: 'i4' }, batch: { rowKey: 'b4' }, qty: -8, date: inDays(-1), note: '' } },
        { key: 'm5', values: { name: 'Приход · Лента атласная бордо', kind: 'Приход', item: { rowKey: 'i5' }, batch: { rowKey: 'b5' }, qty: 100, date: inDays(-20), note: 'Рулоны' } },
        { key: 'm5b', values: { name: 'Продажа · Лента атласная бордо', kind: 'Продажа', item: { rowKey: 'i5' }, batch: { rowKey: 'b5' }, qty: -26, date: inDays(-7), note: 'Упаковка букетов' } },
        { key: 'm6', values: { name: 'Приход · Бумага крафт', kind: 'Приход', item: { rowKey: 'i6' }, batch: { rowKey: 'b6' }, qty: 40, date: inDays(-10), note: '' } },
        { key: 'm6b', values: { name: 'Продажа · Бумага крафт', kind: 'Продажа', item: { rowKey: 'i6' }, batch: { rowKey: 'b6' }, qty: -9, date: inDays(-2), note: '' } },
      ],
    },
    {
      key: 'receipts',
      name: 'Приёмки',
      icon: 'clipboard',
      primary: 'name',
      fields: [
        {
          key: 'name',
          name: 'Приёмка',
          type: 'text',
          help: 'Короткое название накладной. Сервер собирает его из даты: «Приёмка · дд.мм.гггг».',
        },
        {
          key: 'date',
          name: 'Дата',
          type: 'date',
          options: { dateFormat: 'ru', defaultToday: true },
          help: 'Дата приёмки. В новой форме подставляется сегодня.',
        },
        {
          key: 'supplier',
          name: 'Поставщик',
          type: 'text',
          help: 'Опционально: кто привёз поставку. Не обязателен для сохранения.',
        },
        {
          key: 'note',
          name: 'Комментарий',
          type: 'text',
          help: 'Накладная или заметка к поставке. Копируется в партии и журнал движений.',
        },
        {
          key: 'payload',
          name: 'Состав',
          type: 'long_text',
          help: 'Служебное поле формы: JSON со строками { itemId, qty, price }. Сервер раскладывает его в партии и движения.',
        },
        {
          key: 'total',
          name: 'Сумма',
          type: 'number',
          options: { format: 'currency', precision: 2, currency: 'RUB' },
          help: 'Сумма позиций. Пересчитывается сервером при сохранении приёмки.',
        },
      ],
      views: [{ name: 'Все приёмки', type: 'grid', hiddenFields: ['payload'] }],
      rows: [],
    },
  ],
}
