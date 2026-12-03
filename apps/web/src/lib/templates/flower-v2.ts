import { newId } from '@tableapp/schema'
import type { AppV2, AppV2Audience, AppV2Binding, AppV2Grant } from '@tableapp/schema/app-v2'
import { FLOWER_CATALOG_BUILTIN } from '@/lib/flower-catalog-shared'
import { FLOWER_DELIVERY_DEFAULT } from '@/lib/flower-delivery'
import type { BuiltTemplate } from './build'

const writable = new Set(['text', 'long_text', 'number', 'email', 'phone', 'url', 'date', 'datetime', 'checkbox', 'single_select', 'multi_select', 'relation', 'image', 'attachment'])
const roles = { kind: 'roles' as const }
const team: AppV2Audience = { ...roles, roleIds: ['owner', 'staff'] }
const clients: AppV2Audience = { ...roles, roleIds: ['client'] }
/** Owner/staff may open account screens for preview alongside the client. */
const clientsAndTeam: AppV2Audience = { ...roles, roleIds: [...clients.roleIds, 'owner', 'staff'] }

/** Flower shop starter installs as editable builder v2. */
export function isFlowerTemplate(templateId: string) {
  return templateId === 'cvety'
}

/**
 * Demo bouquet/sale rows ship composition as `{ name, qty }`. Rewrite to `{ itemId, name, qty }`
 * by matching «Номенклатура» names so create/update and UI pickers resolve stock.
 * Mutates `built.rows` in place before insert.
 */
export function hydrateFlowerBouquetRows(built: BuiltTemplate) {
  const itemsTable = built.tables.find(table => table.name === 'Номенклатура')
  const bouquetsTable = built.tables.find(table => table.name === 'Букеты')
  const salesTable = built.tables.find(table => table.name === 'Продажи')
  if (!itemsTable) return
  const nameField = built.fields.find(field => field.tableId === itemsTable.id && field.name === 'Наименование')
  if (!nameField) return

  const nameToId = new Map<string, string>()
  for (const row of built.rows) {
    if (row.tableId !== itemsTable.id) continue
    const name = String(row.data[nameField.id] ?? '').trim()
    if (name) nameToId.set(name, row.id)
  }

  const hydrateComposition = (tableId: string | undefined) => {
    if (!tableId) return
    const compositionField = built.fields.find(field => field.tableId === tableId && field.name === 'Состав JSON')
    if (!compositionField) return
    for (const row of built.rows) {
      if (row.tableId !== tableId) continue
      const raw = row.data[compositionField.id]
      if (typeof raw !== 'string' || !raw.trim()) continue
      try {
        const parsed = JSON.parse(raw) as { lines?: { itemId?: string; name?: string; qty?: number }[] }
        const lines = (parsed.lines ?? []).map(line => {
          if (line.itemId?.trim()) return { ...line, itemId: line.itemId.trim() }
          const name = line.name?.trim()
          const itemId = name ? nameToId.get(name) : undefined
          if (!itemId) return line
          return { itemId, name, qty: line.qty }
        })
        row.data[compositionField.id] = JSON.stringify({ lines })
      } catch {
        // leave invalid sample JSON as-is; install still proceeds
      }
    }
  }

  hydrateComposition(bouquetsTable?.id)
  hydrateComposition(salesTable?.id)

  const ordersTable = built.tables.find(table => table.name === 'Заказы')
  if (bouquetsTable && ordersTable) {
    const bouquetNameField = built.fields.find(field => field.tableId === bouquetsTable.id && field.name === 'Название')
    const cartField = built.fields.find(field => field.tableId === ordersTable.id && field.name === 'Корзина JSON')
    if (bouquetNameField && cartField) {
      const bouquetByName = new Map<string, string>()
      for (const row of built.rows) {
        if (row.tableId !== bouquetsTable.id) continue
        const name = String(row.data[bouquetNameField.id] ?? '').trim()
        if (name) bouquetByName.set(name, row.id)
      }
      for (const row of built.rows) {
        if (row.tableId !== ordersTable.id) continue
        const raw = row.data[cartField.id]
        if (typeof raw !== 'string' || !raw.trim()) continue
        try {
          const parsed = JSON.parse(raw) as { requestId?: string; items?: { productId?: string; name?: string; kind?: string; qty?: number; price?: number; compositionText?: string }[] }
          const items = (parsed.items ?? []).map(item => {
            const name = String(item.name || item.productId || '').trim()
            const id = bouquetByName.get(name) || bouquetByName.get(String(item.productId || '').trim())
            if (!id) return item
            return { ...item, productId: id, name: name || item.name, bouquetId: id }
          })
          row.data[cartField.id] = JSON.stringify({ requestId: parsed.requestId || '', items })
        } catch {
          // leave sample cart as-is
        }
      }
    }
  }
}

/**
 * Склад цветка + многострочная приёмка на App V2.
 *
 * `app.flower` binds tables/fields for create_flower_receipt. Остаток из rollup
 * партий; приёмка создаёт партии + движения «Приход» и обновляет свежесть.
 * Техкарты букетов — create_flower_bouquet. FIFO списания — create_flower_writeoff.
 * Касса / продажи — create_flower_sale (FIFO списание kind «Продажа»).
 * Витрина / оформление — place_flower_order (без списания склада; soft-reserve «Доступно»).
 * При place_flower_order executor locks ordersTableId + bouquetsTableId roots.
 */
export function buildFlowerV2App(built: BuiltTemplate, meta: { id: string; workspaceId: string; name: string; slug: string; email: string }): AppV2 {
  const itemsTable = built.tables.find(table => table.name === 'Номенклатура')
  const batchesTable = built.tables.find(table => table.name === 'Партии')
  const movementsTable = built.tables.find(table => table.name === 'Движения')
  const receiptsTable = built.tables.find(table => table.name === 'Приёмки')
  const bouquetsTable = built.tables.find(table => table.name === 'Букеты')
  const salesTable = built.tables.find(table => table.name === 'Продажи')
  const ordersTable = built.tables.find(table => table.name === 'Заказы')
  const clientsTable = built.tables.find(table => table.name === 'Клиенты')
  if (!itemsTable || !batchesTable || !movementsTable || !receiptsTable || !bouquetsTable || !salesTable || !ordersTable || !clientsTable) {
    throw new Error('В шаблоне цветов нет таблиц склада')
  }

  const itemsTableId = itemsTable.id
  const batchesTableId = batchesTable.id
  const movementsTableId = movementsTable.id
  const receiptsTableId = receiptsTable.id
  const clientsTableId = clientsTable.id
  const bouquetsTableId = bouquetsTable.id
  const salesTableId = salesTable.id
  const ordersTableId = ordersTable.id
  const publicAudience: AppV2Audience = { kind: 'public' }

  const fieldByName = (tableId: string, name: string) => {
    const found = built.fields.find(field => field.tableId === tableId && field.name === name)
    if (!found) throw new Error(`В шаблоне цветов нет поля «${name}»`)
    return found.id
  }
  const optionalFieldByName = (tableId: string, name: string) => (
    built.fields.find(field => field.tableId === tableId && field.name === name)?.id
  )
  const choice = (tableId: string, fieldId: string, name: string) => {
    const column = built.fields.find(item => item.id === fieldId && item.tableId === tableId)
    const match = (column?.options as { choices?: { id: string; name: string }[] } | undefined)?.choices?.find(item => item.name === name)
    if (!match) throw new Error(`В шаблоне цветов нет вида «${name}»`)
    return match.id
  }

  const columns = (tableId: string) => built.fields.filter(item => item.tableId === tableId)
  const editable = (tableId: string) => columns(tableId).filter(item => writable.has(item.type)).map(item => item.id)
  const grant = (audience: AppV2Audience, permission: Omit<AppV2Grant, 'audience'>): AppV2Grant => ({ audience, ...permission })
  const input = (fieldId: string, name: string, required: boolean, initialValue: null | AppV2Binding = null) => ({
    id: newId('component'), name, type: 'input' as const, fieldId, label: name, required, visibleTo: null, visibleWhen: null, initialValue,
  })
  const fact = (fieldId: string, label: string) => ({
    id: newId('component'), name: label, type: 'field' as const, label, visibleTo: null, visibleWhen: null, value: { kind: 'row' as const, fieldId },
  })

  const itemName = fieldByName(itemsTableId, 'Наименование')
  const itemBarcode = fieldByName(itemsTableId, 'Штрихкод')
  const itemType = fieldByName(itemsTableId, 'Тип')
  const itemCost = fieldByName(itemsTableId, 'Себестоимость')
  const itemStock = fieldByName(itemsTableId, 'Остаток')
  const itemAge = fieldByName(itemsTableId, 'Возраст, дн.')
  const itemFreshness = fieldByName(itemsTableId, 'Свежесть')
  const itemOldestAt = fieldByName(itemsTableId, 'Старейшая партия')
  const itemBatches = fieldByName(itemsTableId, 'Партии')
  const itemRetailPrice = optionalFieldByName(itemsTableId, 'Цена витрины')
  const itemStorefrontVisible = optionalFieldByName(itemsTableId, 'На витрине')
  const itemDescription = optionalFieldByName(itemsTableId, 'Описание')
  const itemArtKey = optionalFieldByName(itemsTableId, 'Иллюстрация')
  const itemCatalogCategory = optionalFieldByName(itemsTableId, 'Категория витрины')

  const batchName = fieldByName(batchesTableId, 'Партия')
  const batchItem = fieldByName(batchesTableId, 'Позиция')
  const batchQty = fieldByName(batchesTableId, 'Количество')
  const batchRemaining = fieldByName(batchesTableId, 'Остаток партии')
  const batchPrice = fieldByName(batchesTableId, 'Закупочная цена')
  const batchReceivedAt = fieldByName(batchesTableId, 'Дата приёмки')
  const batchSupplier = fieldByName(batchesTableId, 'Поставщик')
  const batchNote = fieldByName(batchesTableId, 'Комментарий')

  const movementName = fieldByName(movementsTableId, 'Операция')
  const movementKind = fieldByName(movementsTableId, 'Вид')
  const movementItem = fieldByName(movementsTableId, 'Позиция')
  const movementBatch = fieldByName(movementsTableId, 'Партия')
  const movementQty = fieldByName(movementsTableId, 'Количество')
  const movementDate = fieldByName(movementsTableId, 'Дата')
  const movementNote = fieldByName(movementsTableId, 'Комментарий')
  const movementReason = fieldByName(movementsTableId, 'Причина')
  const movementCost = fieldByName(movementsTableId, 'Сумма потерь')
  const movementAuthor = fieldByName(movementsTableId, 'Кто списал')
  const typeReceipt = choice(movementsTableId, movementKind, 'Приход')
  const typeWriteOff = choice(movementsTableId, movementKind, 'Списание')
  const typeSale = choice(movementsTableId, movementKind, 'Продажа')
  const reasonWilted = choice(movementsTableId, movementReason, 'Увял')
  const reasonDefect = choice(movementsTableId, movementReason, 'Брак')
  const reasonDisplay = choice(movementsTableId, movementReason, 'Сборка')
  const reasonOther = choice(movementsTableId, movementReason, 'Прочее')

  const receiptName = fieldByName(receiptsTableId, 'Приёмка')
  const receiptDate = fieldByName(receiptsTableId, 'Дата')
  const receiptSupplier = fieldByName(receiptsTableId, 'Поставщик')
  const receiptNote = fieldByName(receiptsTableId, 'Комментарий')
  const receiptPayload = fieldByName(receiptsTableId, 'Состав')
  const receiptTotal = fieldByName(receiptsTableId, 'Сумма')

  const bouquetName = fieldByName(bouquetsTableId, 'Название')
  const bouquetComposition = fieldByName(bouquetsTableId, 'Состав JSON')
  const bouquetCompositionText = fieldByName(bouquetsTableId, 'Состав')
  const bouquetCost = fieldByName(bouquetsTableId, 'Себестоимость')
  const bouquetMarkup = fieldByName(bouquetsTableId, 'Наценка')
  const bouquetPrice = fieldByName(bouquetsTableId, 'Цена')
  const bouquetManualPrice = fieldByName(bouquetsTableId, 'Ручная цена')
  const bouquetMargin = fieldByName(bouquetsTableId, 'Маржа')
  const bouquetAvailable = fieldByName(bouquetsTableId, 'Доступно')
  const bouquetShortfall = fieldByName(bouquetsTableId, 'Нехватка')
  const bouquetOccasions = optionalFieldByName(bouquetsTableId, 'Поводы')
  const bouquetDayDate = optionalFieldByName(bouquetsTableId, 'Букет дня')
  const bouquetDayDiscount = optionalFieldByName(bouquetsTableId, 'Скидка дня %')
  const bouquetBasePrice = optionalFieldByName(bouquetsTableId, 'Цена без скидки')

  const saleName = fieldByName(salesTableId, 'Букет')
  const saleComposition = fieldByName(salesTableId, 'Состав JSON')
  const saleCompositionText = fieldByName(salesTableId, 'Состав')
  const saleCost = fieldByName(salesTableId, 'Себестоимость')
  const saleMarkup = fieldByName(salesTableId, 'Наценка')
  const salePrice = fieldByName(salesTableId, 'Цена')
  const saleManualPrice = fieldByName(salesTableId, 'Ручная цена')
  const saleMargin = fieldByName(salesTableId, 'Маржа')
  const salePayment = fieldByName(salesTableId, 'Оплата')
  const saleDate = fieldByName(salesTableId, 'Дата')
  const saleSeller = fieldByName(salesTableId, 'Продавец')
  const saleClientName = optionalFieldByName(salesTableId, 'Клиент')
  const saleClientPhone = optionalFieldByName(salesTableId, 'Телефон клиента')
  const paymentCash = choice(salesTableId, salePayment, 'Наличные')
  const paymentCard = choice(salesTableId, salePayment, 'Карта')
  const paymentTransfer = choice(salesTableId, salePayment, 'Перевод')

  const clientName = fieldByName(clientsTableId, 'Имя')
  const clientPhone = fieldByName(clientsTableId, 'Телефон')
  const clientNote = fieldByName(clientsTableId, 'Заметка')
  const clientDates = fieldByName(clientsTableId, 'Памятные даты JSON')
  const clientRecipients = fieldByName(clientsTableId, 'Получатели JSON')
  const clientReminders = fieldByName(clientsTableId, 'Напоминания JSON')

  const orderNumber = fieldByName(ordersTableId, 'Номер')
  const orderCreatedAt = fieldByName(ordersTableId, 'Создан')
  const orderFulfillment = fieldByName(ordersTableId, 'Получение')
  const orderDate = fieldByName(ordersTableId, 'Дата')
  const orderSlot = fieldByName(ordersTableId, 'Интервал')
  const orderClientName = fieldByName(ordersTableId, 'Клиент')
  const orderClientPhone = fieldByName(ordersTableId, 'Телефон')
  const orderRecipientOther = fieldByName(ordersTableId, 'Другой получатель')
  const orderRecipientName = fieldByName(ordersTableId, 'Получатель')
  const orderRecipientPhone = fieldByName(ordersTableId, 'Телефон получателя')
  const orderAddress = fieldByName(ordersTableId, 'Адрес')
  const orderCardText = fieldByName(ordersTableId, 'Текст открытки')
  const orderPayment = fieldByName(ordersTableId, 'Оплата')
  const orderStatus = fieldByName(ordersTableId, 'Статус')
  const orderCart = fieldByName(ordersTableId, 'Корзина JSON')
  const orderComposition = fieldByName(ordersTableId, 'Состав')
  const orderTotal = fieldByName(ordersTableId, 'Сумма')
  const orderDeliveryFee = optionalFieldByName(ordersTableId, 'Доставка ₽')
  const orderStockTake = optionalFieldByName(ordersTableId, 'Списание JSON')
  const orderStatusHistory = optionalFieldByName(ordersTableId, 'История статусов')
  const orderSubmission = fieldByName(ordersTableId, 'Ключ оформления')
  const orderPhoto = optionalFieldByName(ordersTableId, 'Фото букета')
  const orderPhotoToken = optionalFieldByName(ordersTableId, 'Токен фото')
  const orderPhotoStatus = optionalFieldByName(ordersTableId, 'Статус фото')
  const orderPhotoComment = optionalFieldByName(ordersTableId, 'Комментарий к фото')
  const orderStatusNew = choice(ordersTableId, orderStatus, 'Новый')
  const orderStatusCollecting = choice(ordersTableId, orderStatus, 'Собирается')
  const orderStatusReady = choice(ordersTableId, orderStatus, 'Готов')
  const orderStatusInDelivery = choice(ordersTableId, orderStatus, 'В доставке')
  const orderStatusDone = choice(ordersTableId, orderStatus, 'Выполнен')
  const orderStatusDelivered = orderStatusDone
  const orderStatusCancelled = choice(ordersTableId, orderStatus, 'Отменён')
  const orderFulfillmentDelivery = choice(ordersTableId, orderFulfillment, 'Доставка')
  const orderFulfillmentPickup = choice(ordersTableId, orderFulfillment, 'Самовывоз')
  const orderPaymentOnReceive = choice(ordersTableId, orderPayment, 'При получении')
  const orderPaymentTransfer = choice(ordersTableId, orderPayment, 'Переводом')
  const orderPhotoStatusSent = orderPhotoStatus ? choice(ordersTableId, orderPhotoStatus, 'Фото отправлено') : undefined
  const orderPhotoStatusConfirmed = orderPhotoStatus ? choice(ordersTableId, orderPhotoStatus, 'Клиент одобрил') : undefined
  const orderPhotoStatusChange = orderPhotoStatus ? choice(ordersTableId, orderPhotoStatus, 'Просит изменить') : undefined

  const typeFlower = choice(itemsTableId, itemType, 'Цветок')
  const typeGreen = choice(itemsTableId, itemType, 'Зелень')
  const typePack = choice(itemsTableId, itemType, 'Упаковка')
  const freshnessFresh = choice(itemsTableId, itemFreshness, 'Свежий')
  const freshnessSoon = choice(itemsTableId, itemFreshness, 'Скоро продать')
  const freshnessSpoil = choice(itemsTableId, itemFreshness, 'Списать')

  const skladScreenId = newId('screen')
  const priemkaScreenId = newId('screen')
  const itemScreenId = newId('screen')
  const itemsNode = newId('component')
  const itemsSource = newId('component')
  const batchesNode = newId('component')
  const batchesSource = newId('component')
  const receiptFormId = newId('component')
  const receiptButton = newId('component')
  const openPriemka = newId('action')
  const openItem = newId('action')
  const saveReceipt = newId('action')
  const createReceiptStep = newId('action')
  const writeOffsScreenId = newId('screen')
  const writeOffFormId = newId('component')
  const writeOffsNode = newId('component')
  const writeOffsSource = newId('component')
  const saleMovesNode = newId('component')
  const saleMovesSource = newId('component')
  const writeOffButton = newId('component')
  const saveWriteOff = newId('action')
  const createWriteOffStep = newId('action')
  const bouquetsScreenId = newId('screen')
  const bouquetFormId = newId('component')
  const orderPhotoFormId = newId('component')
  const orderPhotoInputId = newId('component')
  const bouquetsNode = newId('component')
  const bouquetsSource = newId('component')
  const bouquetButton = newId('component')
  const saveBouquet = newId('action')
  const createBouquetStep = newId('action')
  const kassaScreenId = newId('screen')
  const saleFormId = newId('component')
  const salesScreenId = newId('screen')
  const salesNode = newId('component')
  const salesSource = newId('component')
  const saveSale = newId('action')
  const createSaleStep = newId('action')
  const storefrontScreenId = newId('screen')
  const checkoutScreenId = newId('screen')
  const orderSuccessScreenId = newId('screen')
  const ordersScreenId = newId('screen')
  const todayScreenId = newId('screen')
  const clientsScreenId = newId('screen')
  const clientScreenId = newId('screen')
  const accountOrdersScreenId = newId('screen')
  const accountDatesScreenId = newId('screen')
  const accountProfileScreenId = newId('screen')
  const storefrontNode = newId('component')
  const storefrontSource = newId('component')
  const storefrontGoodsNode = newId('component')
  const storefrontGoodsSource = newId('component')
  const checkoutFormId = newId('component')
  const ordersNode = newId('component')
  const ordersSource = newId('component')
  const catalogEnabled = Boolean(itemRetailPrice && itemStorefrontVisible && itemDescription && itemArtKey && itemCatalogCategory)
  const catalogScreenId = newId('screen')
  const deliveryScreenId = newId('screen')
  const reportsScreenId = newId('screen')
  const catalogProductScreenId = newId('screen')
  const catalogNode = newId('component')
  const catalogSource = newId('component')
  const catalogCreateFormId = newId('component')
  const catalogEditFormId = newId('component')
  const saveCatalogProduct = newId('action')
  const createCatalogProduct = newId('action')
  const createCatalogProductStep = newId('action')
  const openCatalogProduct = newId('action')
  const placeOrder = newId('action')
  const placeOrderStep = newId('action')
  const openOrder = newId('action')
  const defaultMarkupPercent = 100
  const emptyCartJson = '{"requestId":"","items":[]}'

  const detailType = fact(itemType, 'Тип')
  const detailStock = fact(itemStock, 'Остаток')
  const detailCost = fact(itemCost, 'Себестоимость')
  const detailAge = fact(itemAge, 'Возраст, дн.')
  const detailFreshness = fact(itemFreshness, 'Свежесть')
  const detailOldest = fact(itemOldestAt, 'Старейшая партия')
  const batchRemainingFact = fact(batchRemaining, 'Остаток партии')
  const batchPriceFact = fact(batchPrice, 'Закупочная цена')
  const batchDateFact = fact(batchReceivedAt, 'Дата приёмки')

  // Payload stays in the form tree for create_flower_receipt; UI swaps it for FlowerReceiptLinesEditor.
  const receiptInputs = [
    input(receiptDate, 'Дата', true, { kind: 'literal', value: '2026-12-02' }),
    input(receiptSupplier, 'Поставщик', false),
    input(receiptNote, 'Комментарий', false),
    input(receiptPayload, 'Состав', true, { kind: 'literal', value: '{"lines":[]}' }),
  ]
  const receiptFormFields = [receiptDate, receiptSupplier, receiptNote, receiptPayload]
  const writeOffInputs = [
    input(movementDate, 'Дата', true),
    input(movementItem, 'Позиция', true),
    input(movementQty, 'Количество', true, { kind: 'literal', value: 1 }),
    input(movementReason, 'Причина', true),
    input(movementNote, 'Комментарий', false),
  ]
  const writeOffFormFields = [movementDate, movementItem, movementQty, movementReason, movementNote]
  // UI editor fills composition/pricing; server computes text/cost/margin/available/shortfall.
  const bouquetInputs = [
    input(bouquetName, 'Название', true),
    input(bouquetComposition, 'Состав', true, { kind: 'literal', value: '{"lines":[]}' }),
    input(bouquetMarkup, 'Наценка', true, { kind: 'literal', value: defaultMarkupPercent }),
    input(bouquetManualPrice, 'Ручная цена', false, { kind: 'literal', value: false }),
    input(bouquetPrice, 'Цена', false),
    ...(bouquetOccasions ? [input(bouquetOccasions, 'Поводы', false, { kind: 'literal', value: '[]' })] : []),
    ...(bouquetDayDate ? [input(bouquetDayDate, 'Букет дня', false)] : []),
    ...(bouquetDayDiscount ? [input(bouquetDayDiscount, 'Скидка дня %', false, { kind: 'literal', value: 20 })] : []),
    ...(bouquetBasePrice ? [input(bouquetBasePrice, 'Цена без скидки', false)] : []),
  ]
  const bouquetFormFields = [
    bouquetName, bouquetComposition, bouquetMarkup, bouquetManualPrice, bouquetPrice,
    ...(bouquetOccasions ? [bouquetOccasions] : []),
    ...(bouquetDayDate ? [bouquetDayDate] : []),
    ...(bouquetDayDiscount ? [bouquetDayDiscount] : []),
    ...(bouquetBasePrice ? [bouquetBasePrice] : []),
  ]
  const bouquetCreateFields = [
    ...bouquetFormFields,
    bouquetCompositionText,
    bouquetCost,
    bouquetMargin,
    bouquetAvailable,
    bouquetShortfall,
  ]
  const saleInputs = [
    input(saleName, 'Букет', false, { kind: 'literal', value: 'Свой букет' }),
    input(saleComposition, 'Состав', true, { kind: 'literal', value: '{"lines":[]}' }),
    input(saleMarkup, 'Наценка', true, { kind: 'literal', value: defaultMarkupPercent }),
    input(saleManualPrice, 'Ручная цена', false, { kind: 'literal', value: false }),
    input(salePrice, 'Цена', false),
    input(salePayment, 'Оплата', true, { kind: 'literal', value: paymentCash }),
    input(saleDate, 'Дата', true, { kind: 'literal', value: '2026-12-03' }),
  ]
  const saleFormFields = [saleName, saleComposition, saleMarkup, saleManualPrice, salePrice, salePayment, saleDate]
  const saleCreateFields = [
    ...saleFormFields,
    saleCompositionText,
    saleCost,
    saleMargin,
    saleSeller,
    ...(saleClientName ? [saleClientName] : []),
    ...(saleClientPhone ? [saleClientPhone] : []),
  ]
  const clientCreateFields = [clientName, clientPhone, clientNote, clientDates, clientRecipients, clientReminders]
  // Cart/submission stay in the form tree for place_flower_order; UI hides them later.
  const checkoutInputs = [
    input(orderFulfillment, 'Получение', true),
    input(orderDate, 'Дата доставки', true, { kind: 'literal', value: '2026-12-03' }),
    input(orderSlot, 'Интервал', true),
    input(orderClientName, 'Клиент', true),
    input(orderClientPhone, 'Телефон заказчика', true),
    input(orderRecipientOther, 'Другой получатель', false, { kind: 'literal', value: false }),
    input(orderRecipientName, 'Получатель', false),
    input(orderRecipientPhone, 'Телефон получателя', false),
    input(orderAddress, 'Адрес', false),
    input(orderCardText, 'Текст открытки', false),
    input(orderPayment, 'Оплата заказа', true, { kind: 'literal', value: orderPaymentOnReceive }),
    input(orderCart, 'Корзина JSON', false, { kind: 'literal', value: emptyCartJson }),
    input(orderSubmission, 'Ключ оформления', false),
  ]
  const checkoutFormFields = [
    orderFulfillment, orderDate, orderSlot, orderClientName, orderClientPhone,
    orderRecipientOther, orderRecipientName, orderRecipientPhone, orderAddress,
    orderCardText, orderPayment, orderCart, orderSubmission,
  ]
  const catalogProductInputs = (create: boolean) => catalogEnabled ? [
    input(itemName, 'Наименование', true),
    ...(create ? [input(itemType, 'Тип', true, { kind: 'literal', value: typePack })] : []),
    input(itemCatalogCategory!, 'Категория витрины', false),
    input(itemArtKey!, 'Иллюстрация', false),
    input(itemRetailPrice!, 'Цена витрины', false),
    input(itemCost, 'Себестоимость', false),
    input(itemStorefrontVisible!, 'На витрине', false, { kind: 'literal', value: true }),
    input(itemDescription!, 'Описание', false),
    ...(itemBarcode ? [input(itemBarcode, 'Штрихкод', false)] : []),
  ] : []
  const catalogCreateInputs = catalogProductInputs(true)
  const catalogEditInputs = catalogProductInputs(false)
  const catalogCreateFields = catalogCreateInputs.map(item => item.fieldId)
  const catalogEditFields = catalogEditInputs.map(item => item.fieldId)
  const successNumber = fact(orderNumber, 'Номер')
  const successDate = fact(orderDate, 'Дата')
  const successSlot = fact(orderSlot, 'Интервал')
  const successTotal = fact(orderTotal, 'Сумма')
  const successStatus = fact(orderStatus, 'Статус')
  const successComposition = fact(orderComposition, 'Состав')
  const batchCreateFields = [batchName, batchItem, batchQty, batchRemaining, batchPrice, batchReceivedAt, batchSupplier, batchNote]
  const movementCreateFields = [movementName, movementKind, movementItem, movementBatch, movementQty, movementDate, movementNote, movementReason, movementCost, movementAuthor]
  const itemUpdateFields = [itemOldestAt, itemFreshness, itemBatches, itemCost]
  const receiptCreateFields = [...receiptFormFields, receiptName, receiptTotal]
  const bouquetPublicFields = [bouquetName, bouquetComposition, bouquetCompositionText, bouquetPrice, bouquetAvailable]
  const itemPublicFields = [
    itemName,
    itemType,
    itemStock,
    ...(itemRetailPrice ? [itemRetailPrice] : []),
    ...(itemStorefrontVisible ? [itemStorefrontVisible] : []),
    ...(itemDescription ? [itemDescription] : []),
    ...(itemArtKey ? [itemArtKey] : []),
    ...(itemCatalogCategory ? [itemCatalogCategory] : []),
  ]
  // Guests need these success-page fields after place_flower_order; phones/address/card/cart stay private.
  const orderPublicFields = [
    orderNumber, orderCreatedAt, orderDate, orderSlot, orderFulfillment,
    orderTotal, orderStatus, orderComposition, orderPayment, orderClientName,
  ]

  return {
    formatVersion: 2,
    id: meta.id,
    workspaceId: meta.workspaceId,
    name: meta.name,
    slug: meta.slug,
    purpose: 'business',
    appearance: { navigation: 'sidebar', icon: 'box', density: 'regular', corners: 'rounded', mark: 'flowers' },
    theme: { accent: 'scatta', scheme: 'light', logoKey: null, iconKey: null },
    roles: [
      { id: 'owner', name: 'Владелец' },
      { id: 'staff', name: 'Сотрудник' },
      { id: 'client', name: 'Клиент' },
    ],
    authentication: {
      mode: 'verified_email',
      defaultRoleId: 'client',
      members: [{ email: meta.email.trim().toLowerCase(), roleIds: ['owner'], company: '' }],
    },
    homeScreenId: todayScreenId,
    screens: [
      {
        id: todayScreenId,
        name: 'Сегодня',
        menuLabel: 'Сегодня',
        icon: 'calendar',
        navigation: true,
        audience: team,
        contextTableId: null,
        // Runtime-only (FlowerTodayScreen): loads via flower-order-actions.
        rootIds: [],
        events: { enter: null },
      },
      {
        id: skladScreenId,
        name: 'Склад цветка',
        menuLabel: 'Склад цветка',
        icon: 'box',
        navigation: true,
        audience: team,
        contextTableId: null,
        rootIds: [receiptButton, itemsNode],
        events: { enter: null },
      },
      {
        id: priemkaScreenId,
        name: 'Приёмка',
        menuLabel: 'Приёмка',
        icon: 'clipboard',
        navigation: true,
        audience: team,
        contextTableId: null,
        rootIds: [receiptFormId],
        events: { enter: null },
      },
      {
        id: writeOffsScreenId,
        name: 'Списания',
        menuLabel: 'Списания',
        icon: 'trash',
        navigation: true,
        audience: team,
        contextTableId: null,
        rootIds: [writeOffButton, writeOffFormId, writeOffsNode],
        events: { enter: null },
      },
      {
        id: bouquetsScreenId,
        name: 'Букеты',
        menuLabel: 'Букеты',
        icon: 'heart',
        navigation: true,
        audience: team,
        contextTableId: null,
        rootIds: [bouquetButton, bouquetFormId, bouquetsNode],
        events: { enter: null },
      },
      ...(catalogEnabled ? [
        {
          id: catalogScreenId,
          name: 'Товары',
          menuLabel: 'Товары',
          icon: 'tag',
          navigation: true,
          audience: team,
          contextTableId: null,
          rootIds: [catalogNode, catalogCreateFormId],
          events: { enter: null },
        },
        {
          id: catalogProductScreenId,
          name: 'Товар',
          icon: 'tag',
          navigation: false,
          audience: team,
          contextTableId: itemsTableId,
          recordTitleFieldId: itemName,
          rootIds: [catalogEditFormId],
          events: { enter: null },
        },
      ] : []),
      {
        id: kassaScreenId,
        name: 'Продажа в зале',
        menuLabel: 'Продажа в зале',
        icon: 'wallet',
        navigation: true,
        audience: team,
        contextTableId: null,
        // saleMovesNode is a data-only collection for «Часто продают» (hidden in the form UI).
        rootIds: [saleFormId, saleMovesNode],
        events: { enter: null },
      },
      {
        id: salesScreenId,
        name: 'Продажи',
        menuLabel: 'Продажи',
        icon: 'receipt',
        navigation: true,
        audience: team,
        contextTableId: null,
        rootIds: [salesNode],
        events: { enter: null },
      },
      {
        id: storefrontScreenId,
        name: 'Витрина',
        menuLabel: 'Букеты',
        icon: 'heart',
        // Client page only — not in owner or guest app nav (FlowerClientHeader).
        navigation: false,
        audience: publicAudience,
        contextTableId: null,
        // storefrontGoodsNode is data-only — client catalog loads items beside bouquets.
        rootIds: [storefrontNode, storefrontGoodsNode],
        events: { enter: null },
      },
      {
        id: checkoutScreenId,
        name: 'Оформление',
        menuLabel: 'Корзина',
        icon: 'clipboard',
        navigation: false,
        audience: publicAudience,
        contextTableId: null,
        rootIds: [checkoutFormId],
        events: { enter: null },
      },
      {
        id: orderSuccessScreenId,
        name: 'Заказ принят',
        icon: 'receipt',
        navigation: false,
        audience: publicAudience,
        contextTableId: ordersTableId,
        recordTitleFieldId: orderNumber,
        rootIds: [successNumber.id, successDate.id, successSlot.id, successTotal.id, successStatus.id, successComposition.id],
        events: { enter: null },
      },
      {
        id: ordersScreenId,
        name: 'Заказы',
        menuLabel: 'Заказы',
        icon: 'receipt',
        navigation: true,
        audience: team,
        contextTableId: null,
        // orderPhotoFormId is data-only for upload authorization from the board detail.
        rootIds: [ordersNode, ...(orderPhoto ? [orderPhotoFormId] : [])],
        events: { enter: null },
      },
      {
        id: clientsScreenId,
        name: 'Клиенты',
        menuLabel: 'Клиенты',
        icon: 'users',
        navigation: true,
        audience: team,
        contextTableId: null,
        // Runtime-only (FlowerClientsScreen).
        rootIds: [],
        events: { enter: null },
      },
      {
        id: clientScreenId,
        name: 'Клиент',
        icon: 'user',
        navigation: false,
        audience: team,
        contextTableId: clientsTableId,
        recordTitleFieldId: clientName,
        // Runtime-only card (FlowerClientCard).
        rootIds: [],
        events: { enter: null },
      },
      {
        id: accountOrdersScreenId,
        name: 'Мои заказы',
        menuLabel: 'Мои заказы',
        icon: 'receipt',
        navigation: true,
        audience: clientsAndTeam,
        contextTableId: null,
        // Runtime-only (FlowerAccountOrdersScreen).
        rootIds: [],
        events: { enter: null },
      },
      {
        id: accountDatesScreenId,
        name: 'Памятные даты',
        menuLabel: 'Памятные даты',
        icon: 'calendar',
        navigation: true,
        audience: clientsAndTeam,
        contextTableId: null,
        // Runtime-only (FlowerAccountDatesScreen).
        rootIds: [],
        events: { enter: null },
      },
      {
        id: accountProfileScreenId,
        name: 'Профиль',
        menuLabel: 'Профиль',
        icon: 'user',
        navigation: true,
        audience: clientsAndTeam,
        contextTableId: null,
        // Runtime-only (FlowerAccountProfileScreen).
        rootIds: [],
        events: { enter: null },
      },
      {
        // Runtime-only page (FlowerDeliveryEditor): no nodes, it edits app.flower.delivery.
        id: deliveryScreenId,
        name: 'Доставка',
        menuLabel: 'Доставка',
        icon: 'truck',
        navigation: true,
        audience: team,
        contextTableId: null,
        rootIds: [],
        events: { enter: null },
      },
      {
        // Runtime-only page (FlowerReportsScreen).
        id: reportsScreenId,
        name: 'Отчёты',
        menuLabel: 'Отчёты',
        icon: 'chart',
        navigation: true,
        audience: team,
        contextTableId: null,
        rootIds: [],
        events: { enter: null },
      },
      {
        id: itemScreenId,
        name: 'Позиция',
        icon: 'tag',
        navigation: false,
        audience: team,
        contextTableId: itemsTableId,
        recordTitleFieldId: itemName,
        rootIds: [detailType.id, detailStock.id, detailCost.id, detailAge.id, detailFreshness.id, detailOldest.id, batchesNode],
        events: { enter: null },
      },
    ],
    nodes: [
      {
        id: receiptButton,
        name: 'Приёмка',
        type: 'button',
        label: 'Приёмка',
        variant: 'primary',
        visibleTo: team,
        visibleWhen: null,
        events: { press: openPriemka },
      },
      {
        id: writeOffButton,
        name: 'Списать',
        type: 'button',
        label: 'Списать',
        variant: 'primary',
        visibleTo: team,
        visibleWhen: null,
        events: { press: null },
      },
      {
        id: bouquetButton,
        name: 'Новый букет',
        type: 'button',
        label: 'Новый букет',
        variant: 'primary',
        visibleTo: team,
        visibleWhen: null,
        events: { press: null },
      },
      {
        id: itemsNode,
        name: 'Номенклатура',
        type: 'collection',
        visibleTo: null,
        visibleWhen: null,
        sourceId: itemsSource,
        layout: 'list',
        titleFieldId: itemName,
        subtitleFieldId: itemFreshness,
        statusFieldId: itemFreshness,
        cardDetailFieldId: itemStock,
        itemIds: [],
        events: { itemPress: openItem },
      },
      detailType,
      detailStock,
      detailCost,
      detailAge,
      detailFreshness,
      detailOldest,
      // Партии по полю «Позиция» (не через обратную связь номенклатуры) — новые приёмки видны сразу.
      {
        id: batchesNode,
        name: 'Партии',
        type: 'collection',
        visibleTo: null,
        visibleWhen: null,
        sourceId: batchesSource,
        layout: 'list',
        titleFieldId: batchName,
        subtitleFieldId: batchReceivedAt,
        cardDetailFieldId: batchRemaining,
        itemIds: [batchRemainingFact.id, batchPriceFact.id, batchDateFact.id],
        events: { itemPress: null },
      },
      batchRemainingFact,
      batchPriceFact,
      batchDateFact,
      {
        id: receiptFormId,
        name: 'Приёмка',
        type: 'form',
        visibleTo: team,
        visibleWhen: null,
        tableId: receiptsTableId,
        mode: 'create',
        childIds: receiptInputs.map(item => item.id),
        events: { submit: saveReceipt },
        submitLabel: 'Провести приёмку',
      },
      ...receiptInputs,
      {
        id: writeOffFormId,
        name: 'Списание',
        type: 'form',
        visibleTo: team,
        visibleWhen: null,
        tableId: movementsTableId,
        mode: 'create',
        childIds: writeOffInputs.map(item => item.id),
        events: { submit: saveWriteOff },
        submitLabel: 'Списать',
      },
      ...writeOffInputs,
      {
        id: writeOffsNode,
        name: 'Списания',
        type: 'collection',
        visibleTo: null,
        visibleWhen: null,
        sourceId: writeOffsSource,
        layout: 'list',
        titleFieldId: movementName,
        subtitleFieldId: movementDate,
        statusFieldId: movementReason,
        cardDetailFieldId: movementCost,
        itemIds: [],
        events: { itemPress: null },
      },
      {
        id: saleMovesNode,
        name: 'Продажи склада',
        type: 'collection',
        // Data-only helper for «Часто продают»; UI hides collection roots on flower-kassa.
        visibleTo: null,
        visibleWhen: null,
        sourceId: saleMovesSource,
        layout: 'list',
        titleFieldId: movementName,
        subtitleFieldId: movementDate,
        cardDetailFieldId: movementQty,
        itemIds: [],
        events: { itemPress: null },
      },
      {
        id: bouquetFormId,
        name: 'Букет',
        type: 'form',
        visibleTo: team,
        visibleWhen: null,
        tableId: bouquetsTableId,
        mode: 'create',
        childIds: bouquetInputs.map(item => item.id),
        events: { submit: saveBouquet },
        submitLabel: 'Сохранить букет',
      },
      ...bouquetInputs,
      {
        id: bouquetsNode,
        name: 'Букеты',
        type: 'collection',
        visibleTo: null,
        visibleWhen: null,
        sourceId: bouquetsSource,
        layout: 'list',
        titleFieldId: bouquetName,
        subtitleFieldId: bouquetCompositionText,
        cardDetailFieldId: bouquetPrice,
        itemIds: [],
        events: { itemPress: null },
      },
      ...(catalogEnabled ? [
        {
          id: catalogNode,
          name: 'Товары',
          type: 'collection' as const,
          visibleTo: null,
          visibleWhen: null,
          sourceId: catalogSource,
          // cards (not list): keeps pickers that search for the nomenclature list on itemsNode.
          layout: 'cards' as const,
          titleFieldId: itemName,
          subtitleFieldId: itemCatalogCategory!,
          cardDetailFieldId: itemRetailPrice!,
          itemIds: [],
          events: { itemPress: openCatalogProduct },
        },
        {
          id: catalogCreateFormId,
          name: 'Новый товар',
          type: 'form' as const,
          visibleTo: team,
          visibleWhen: null,
          tableId: itemsTableId,
          mode: 'create' as const,
          childIds: catalogCreateInputs.map(item => item.id),
          events: { submit: createCatalogProduct },
          submitLabel: 'Сохранить товар',
        },
        ...catalogCreateInputs,
        {
          id: catalogEditFormId,
          name: 'Изменить товар',
          type: 'form' as const,
          visibleTo: team,
          visibleWhen: null,
          tableId: itemsTableId,
          mode: 'edit' as const,
          childIds: catalogEditInputs.map(item => item.id),
          events: { submit: saveCatalogProduct },
          submitLabel: 'Сохранить',
        },
        ...catalogEditInputs,
      ] : []),
      {
        id: saleFormId,
        name: 'Продажа в зале',
        type: 'form',
        visibleTo: team,
        visibleWhen: null,
        tableId: salesTableId,
        mode: 'create',
        childIds: saleInputs.map(item => item.id),
        events: { submit: saveSale },
        submitLabel: 'Продать',
      },
      ...saleInputs,
      {
        id: salesNode,
        name: 'Продажи',
        type: 'collection',
        visibleTo: null,
        visibleWhen: null,
        sourceId: salesSource,
        layout: 'list',
        titleFieldId: saleName,
        subtitleFieldId: saleCompositionText,
        statusFieldId: salePayment,
        cardDetailFieldId: salePrice,
        itemIds: [],
        events: { itemPress: null },
      },
      {
        id: storefrontNode,
        name: 'Витрина',
        type: 'collection',
        visibleTo: null,
        visibleWhen: null,
        sourceId: storefrontSource,
        layout: 'catalog',
        titleFieldId: bouquetName,
        subtitleFieldId: bouquetCompositionText,
        cardDetailFieldId: bouquetPrice,
        itemIds: [],
        events: { itemPress: null },
      },
      {
        id: storefrontGoodsNode,
        name: 'Товары витрины',
        type: 'collection',
        // Data-only helper for storefront goods/flowers; UI uses FlowerStorefrontLive.
        visibleTo: null,
        visibleWhen: null,
        sourceId: storefrontGoodsSource,
        layout: 'list',
        titleFieldId: itemName,
        subtitleFieldId: itemCatalogCategory ?? itemType,
        cardDetailFieldId: itemRetailPrice ?? itemStock,
        itemIds: [],
        events: { itemPress: null },
      },
      {
        id: checkoutFormId,
        name: 'Оформление',
        type: 'form',
        visibleTo: publicAudience,
        visibleWhen: null,
        tableId: ordersTableId,
        mode: 'create',
        childIds: checkoutInputs.map(item => item.id),
        events: { submit: placeOrder },
        submitLabel: 'Оформить заказ',
      },
      ...checkoutInputs,
      successNumber,
      successDate,
      successSlot,
      successTotal,
      successStatus,
      successComposition,
      {
        id: ordersNode,
        name: 'Заказы',
        type: 'collection',
        visibleTo: null,
        visibleWhen: null,
        sourceId: ordersSource,
        layout: 'list',
        titleFieldId: orderNumber,
        subtitleFieldId: orderStatus,
        dateFieldId: orderCreatedAt,
        cardDetailFieldId: orderTotal,
        itemIds: [],
        events: { itemPress: openOrder },
      },
      ...(orderPhoto ? [
        {
          id: orderPhotoFormId,
          name: 'Фото букета',
          type: 'form' as const,
          visibleTo: team,
          visibleWhen: null,
          tableId: ordersTableId,
          // create mode: screen has no row context; upload stays unbound until saveFlowerOrderPhoto links it.
          mode: 'create' as const,
          childIds: [orderPhotoInputId],
          events: { submit: null },
          submitLabel: 'Сохранить фото',
        },
        {
          id: orderPhotoInputId,
          name: 'Фото букета',
          type: 'input' as const,
          fieldId: orderPhoto,
          label: 'Фото букета',
          required: false,
          visibleTo: null,
          visibleWhen: null,
          initialValue: null,
        },
      ] : []),
    ],
    sources: [
      {
        id: itemsSource,
        tableId: itemsTableId,
        viewId: null,
        filter: null,
        sorts: [{ fieldId: itemName, direction: 'asc' }],
        searchFieldIds: [itemName, itemType, ...(itemBarcode ? [itemBarcode] : [])],
        pageSize: 100,
      },
      ...(catalogEnabled ? [{
        id: catalogSource,
        tableId: itemsTableId,
        viewId: null,
        filter: null,
        sorts: [{ fieldId: itemName, direction: 'asc' as const }],
        searchFieldIds: [itemName, ...(itemBarcode ? [itemBarcode] : [])],
        pageSize: 100,
      }] : []),
      {
        id: writeOffsSource,
        tableId: movementsTableId,
        viewId: null,
        filter: { op: 'eq', left: { kind: 'row', fieldId: movementKind }, right: { kind: 'literal', value: typeWriteOff } },
        sorts: [{ fieldId: movementDate, direction: 'desc' }],
        searchFieldIds: [movementName, movementReason, movementAuthor],
        pageSize: 40,
      },
      {
        id: saleMovesSource,
        tableId: movementsTableId,
        viewId: null,
        filter: { op: 'eq', left: { kind: 'row', fieldId: movementKind }, right: { kind: 'literal', value: typeSale } },
        sorts: [{ fieldId: movementDate, direction: 'desc' }],
        searchFieldIds: [movementName],
        pageSize: 100,
      },
      {
        id: bouquetsSource,
        tableId: bouquetsTableId,
        viewId: null,
        filter: null,
        sorts: [{ fieldId: bouquetName, direction: 'asc' }],
        searchFieldIds: [bouquetName, bouquetCompositionText],
        pageSize: 40,
      },
      {
        id: salesSource,
        tableId: salesTableId,
        viewId: null,
        filter: null,
        sorts: [{ fieldId: saleDate, direction: 'desc' }],
        searchFieldIds: [saleName, saleCompositionText, saleSeller],
        pageSize: 40,
      },
      {
        id: storefrontSource,
        tableId: bouquetsTableId,
        viewId: null,
        filter: null,
        sorts: [{ fieldId: bouquetName, direction: 'asc' }],
        searchFieldIds: [bouquetName, bouquetCompositionText],
        pageSize: 40,
      },
      {
        id: storefrontGoodsSource,
        tableId: itemsTableId,
        viewId: null,
        // No server filter — storefrontVisible is applied client-side so checkbox storage quirks don't empty the catalog.
        filter: null,
        sorts: [{ fieldId: itemName, direction: 'asc' }],
        searchFieldIds: [itemName, ...(itemCatalogCategory ? [itemCatalogCategory] : [])],
        pageSize: 100,
      },
      {
        id: ordersSource,
        tableId: ordersTableId,
        viewId: null,
        filter: null,
        sorts: [{ fieldId: orderCreatedAt, direction: 'desc' }],
        searchFieldIds: [orderNumber, orderClientName, orderClientPhone],
        pageSize: 40,
      },
      {
        id: batchesSource,
        tableId: batchesTableId,
        screenTableId: itemsTableId,
        viewId: null,
        filter: { op: 'includes', left: { kind: 'row', fieldId: batchItem }, right: { kind: 'screen_row_id' } },
        sorts: [{ fieldId: batchReceivedAt, direction: 'asc' }],
        searchFieldIds: [],
        pageSize: 30,
      },
    ],
    workflows: [
      {
        id: openPriemka,
        name: 'Открыть приёмку',
        input: { rowTableId: null, formId: null, screenTableId: null },
        steps: [{ id: newId('action'), type: 'open_screen', screenId: priemkaScreenId, record: null }],
      },
      {
        id: openItem,
        name: 'Открыть позицию',
        input: { rowTableId: itemsTableId, formId: null, screenTableId: null },
        steps: [{ id: newId('action'), type: 'open_screen', screenId: itemScreenId, record: { kind: 'current' } }],
      },
      {
        id: saveReceipt,
        name: 'Провести приёмку',
        input: { rowTableId: null, formId: receiptFormId, screenTableId: null },
        steps: [
          {
            id: createReceiptStep,
            type: 'create_flower_receipt',
            tableId: receiptsTableId,
            values: Object.fromEntries(receiptFormFields.map(fieldId => [fieldId, { kind: 'form' as const, formId: receiptFormId, fieldId }])),
          },
          { id: newId('action'), type: 'notify', message: { kind: 'literal', value: 'Приёмка проведена' } },
          { id: newId('action'), type: 'open_screen', screenId: skladScreenId, record: null },
        ],
      },
      {
        id: saveWriteOff,
        name: 'Списать',
        input: { rowTableId: null, formId: writeOffFormId, screenTableId: null },
        steps: [
          {
            id: createWriteOffStep,
            type: 'create_flower_writeoff',
            tableId: movementsTableId,
            values: Object.fromEntries(writeOffFormFields.map(fieldId => [fieldId, { kind: 'form' as const, formId: writeOffFormId, fieldId }])),
          },
          { id: newId('action'), type: 'notify', message: { kind: 'literal', value: 'Списание проведено' } },
        ],
      },
      {
        id: saveBouquet,
        name: 'Сохранить букет',
        input: { rowTableId: null, formId: bouquetFormId, screenTableId: null },
        steps: [
          {
            id: createBouquetStep,
            type: 'create_flower_bouquet',
            tableId: bouquetsTableId,
            values: Object.fromEntries(bouquetFormFields.map(fieldId => [fieldId, { kind: 'form' as const, formId: bouquetFormId, fieldId }])),
          },
          { id: newId('action'), type: 'notify', message: { kind: 'literal', value: 'Букет сохранён' } },
        ],
      },
      {
        id: saveSale,
        name: 'Продать',
        input: { rowTableId: null, formId: saleFormId, screenTableId: null },
        steps: [
          {
            id: createSaleStep,
            type: 'create_flower_sale',
            tableId: salesTableId,
            values: Object.fromEntries(saleFormFields.map(fieldId => [fieldId, { kind: 'form' as const, formId: saleFormId, fieldId }])),
          },
          { id: newId('action'), type: 'notify', message: { kind: 'literal', value: 'Продажа проведена' } },
        ],
      },
      {
        id: placeOrder,
        name: 'Оформить заказ',
        input: { rowTableId: null, formId: checkoutFormId, screenTableId: null },
        steps: [
          {
            id: placeOrderStep,
            type: 'place_flower_order',
            tableId: ordersTableId,
            values: Object.fromEntries(checkoutFormFields.map(fieldId => [fieldId, { kind: 'form' as const, formId: checkoutFormId, fieldId }])),
          },
          { id: newId('action'), type: 'notify', message: { kind: 'literal', value: 'Заказ принят. Мы свяжемся, чтобы подтвердить. Оплаты онлайн нет.' } },
          { id: newId('action'), type: 'open_screen', screenId: orderSuccessScreenId, record: { kind: 'result', stepId: placeOrderStep } },
        ],
      },
      ...(catalogEnabled ? [
        {
          id: openCatalogProduct,
          name: 'Открыть товар',
          input: { rowTableId: itemsTableId, formId: null, screenTableId: null },
          steps: [{ id: newId('action'), type: 'open_screen' as const, screenId: catalogProductScreenId, record: { kind: 'current' as const } }],
        },
        {
          id: createCatalogProduct,
          name: 'Создать товар',
          input: { rowTableId: null, formId: catalogCreateFormId, screenTableId: null },
          steps: [
            {
              id: createCatalogProductStep,
              type: 'create_row' as const,
              tableId: itemsTableId,
              values: Object.fromEntries(catalogCreateFields.map(fieldId => [fieldId, { kind: 'form' as const, formId: catalogCreateFormId, fieldId }])),
            },
            { id: newId('action'), type: 'notify' as const, message: { kind: 'literal' as const, value: 'Товар добавлен. Оформите приёмку, чтобы появился остаток.' } },
            { id: newId('action'), type: 'open_screen' as const, screenId: catalogProductScreenId, record: { kind: 'result' as const, stepId: createCatalogProductStep } },
          ],
        },
        {
          id: saveCatalogProduct,
          name: 'Изменить товар',
          input: { rowTableId: itemsTableId, formId: catalogEditFormId, screenTableId: itemsTableId },
          steps: [
            {
              id: newId('action'),
              type: 'update_row' as const,
              tableId: itemsTableId,
              target: { kind: 'current' as const },
              values: Object.fromEntries(catalogEditFields.map(fieldId => [fieldId, { kind: 'form' as const, formId: catalogEditFormId, fieldId }])),
            },
            { id: newId('action'), type: 'notify' as const, message: { kind: 'literal' as const, value: 'Карточка товара обновлена.' } },
            { id: newId('action'), type: 'open_screen' as const, screenId: catalogScreenId, record: null },
          ],
        },
      ] : []),
      {
        id: openOrder,
        name: 'Открыть заказ',
        input: { rowTableId: ordersTableId, formId: null, screenTableId: null },
        steps: [{ id: newId('action'), type: 'open_screen', screenId: orderSuccessScreenId, record: { kind: 'current' } }],
      },
    ],
    policy: {
      tables: [
        {
          tableId: itemsTableId,
          grants: [
            grant(publicAudience, {
              read: { fieldIds: itemPublicFields, rows: { kind: 'all' } },
            }),
            grant(team, {
              read: { fieldIds: columns(itemsTableId).map(item => item.id), rows: { kind: 'all' } },
              ...(catalogEnabled ? { create: { fieldIds: catalogCreateFields } } : {}),
              update: { fieldIds: [...new Set([...editable(itemsTableId).filter(id => id !== itemBatches), ...itemUpdateFields])], rows: { kind: 'all' } },
            }),
          ],
        },
        {
          tableId: batchesTableId,
          grants: [
            grant(team, {
              read: { fieldIds: columns(batchesTableId).map(item => item.id), rows: { kind: 'all' } },
              create: { fieldIds: batchCreateFields },
              update: { fieldIds: editable(batchesTableId), rows: { kind: 'all' } },
            }),
          ],
        },
        {
          tableId: movementsTableId,
          grants: [
            grant(team, {
              read: { fieldIds: columns(movementsTableId).map(item => item.id), rows: { kind: 'all' } },
              create: { fieldIds: movementCreateFields },
            }),
          ],
        },
        {
          tableId: receiptsTableId,
          grants: [
            grant(team, {
              read: { fieldIds: columns(receiptsTableId).map(item => item.id), rows: { kind: 'all' } },
              create: { fieldIds: receiptCreateFields },
            }),
          ],
        },
        {
          tableId: bouquetsTableId,
          grants: [
            grant(publicAudience, {
              read: { fieldIds: bouquetPublicFields, rows: { kind: 'all' } },
            }),
            grant(team, {
              read: { fieldIds: columns(bouquetsTableId).map(item => item.id), rows: { kind: 'all' } },
              create: { fieldIds: bouquetCreateFields },
              update: { fieldIds: bouquetCreateFields, rows: { kind: 'all' } },
            }),
          ],
        },
        {
          tableId: salesTableId,
          grants: [
            grant(team, {
              read: { fieldIds: columns(salesTableId).map(item => item.id), rows: { kind: 'all' } },
              create: { fieldIds: saleCreateFields },
            }),
          ],
        },
        {
          tableId: ordersTableId,
          grants: [
            grant(publicAudience, {
              read: { fieldIds: orderPublicFields, rows: { kind: 'all' } },
            }),
            grant(team, {
              read: { fieldIds: columns(ordersTableId).map(item => item.id), rows: { kind: 'all' } },
              create: { fieldIds: columns(ordersTableId).map(item => item.id) },
              update: { fieldIds: columns(ordersTableId).map(item => item.id), rows: { kind: 'all' } },
            }),
          ],
        },
        {
          tableId: clientsTableId,
          grants: [
            grant(team, {
              read: { fieldIds: columns(clientsTableId).map(item => item.id), rows: { kind: 'all' } },
              create: { fieldIds: clientCreateFields },
              update: { fieldIds: clientCreateFields, rows: { kind: 'all' } },
            }),
          ],
        },
      ],
      workflows: [
        { workflowId: openPriemka, audience: team },
        { workflowId: openItem, audience: team },
        { workflowId: saveReceipt, audience: team },
        { workflowId: saveWriteOff, audience: team },
        { workflowId: saveBouquet, audience: team },
        { workflowId: saveSale, audience: team },
        { workflowId: placeOrder, audience: publicAudience },
        { workflowId: openOrder, audience: team },
        ...(catalogEnabled ? [
          { workflowId: openCatalogProduct, audience: team },
          { workflowId: createCatalogProduct, audience: team },
          { workflowId: saveCatalogProduct, audience: team },
        ] : []),
      ],
    },
    flower: {
      itemsTableId,
      batchesTableId,
      movementsTableId,
      receiptsTableId,
      skladScreenId,
      priemkaScreenId,
      itemScreenId,
      receiptFormId,
      itemNameFieldId: itemName,
      itemTypeFieldId: itemType,
      itemStockFieldId: itemStock,
      itemCostFieldId: itemCost,
      itemAgeFieldId: itemAge,
      itemFreshnessFieldId: itemFreshness,
      itemOldestFieldId: itemOldestAt,
      ...(itemBarcode ? { itemBarcodeFieldId: itemBarcode } : {}),
      typeFlower,
      typeGreen,
      typePack,
      freshnessFresh,
      freshnessSoon,
      freshnessSpoil,
      receiptDateFieldId: receiptDate,
      receiptSupplierFieldId: receiptSupplier,
      receiptNoteFieldId: receiptNote,
      receiptPayloadFieldId: receiptPayload,
      receiptTotalFieldId: receiptTotal,
      batchItemFieldId: batchItem,
      batchQtyFieldId: batchQty,
      batchRemainingFieldId: batchRemaining,
      batchPriceFieldId: batchPrice,
      batchReceivedAtFieldId: batchReceivedAt,
      batchSupplierFieldId: batchSupplier,
      batchNoteFieldId: batchNote,
      batchNameFieldId: batchName,
      movementNameFieldId: movementName,
      movementKindFieldId: movementKind,
      movementItemFieldId: movementItem,
      movementBatchFieldId: movementBatch,
      movementQtyFieldId: movementQty,
      movementDateFieldId: movementDate,
      movementNoteFieldId: movementNote,
      movementReasonFieldId: movementReason,
      movementCostFieldId: movementCost,
      movementAuthorFieldId: movementAuthor,
      typeReceipt,
      typeWriteOff,
      typeSale,
      writeOffsScreenId,
      writeOffFormId,
      reasonWilted,
      reasonDefect,
      reasonDisplay,
      reasonOther,
      flowerFreshMaxDays: 7,
      flowerSoonMaxDays: 14,
      greenFreshMaxDays: 5,
      greenSoonMaxDays: 10,
      bouquetsTableId,
      bouquetsScreenId,
      bouquetFormId,
      bouquetNameFieldId: bouquetName,
      bouquetCompositionFieldId: bouquetComposition,
      bouquetCompositionTextFieldId: bouquetCompositionText,
      bouquetCostFieldId: bouquetCost,
      bouquetMarkupFieldId: bouquetMarkup,
      bouquetPriceFieldId: bouquetPrice,
      bouquetManualPriceFieldId: bouquetManualPrice,
      bouquetMarginFieldId: bouquetMargin,
      bouquetAvailableFieldId: bouquetAvailable,
      bouquetShortfallFieldId: bouquetShortfall,
      ...(bouquetOccasions ? { bouquetOccasionsFieldId: bouquetOccasions } : {}),
      ...(bouquetDayDate ? { bouquetDayDateFieldId: bouquetDayDate } : {}),
      ...(bouquetDayDiscount ? { bouquetDayDiscountFieldId: bouquetDayDiscount } : {}),
      ...(bouquetBasePrice ? { bouquetBasePriceFieldId: bouquetBasePrice } : {}),
      defaultMarkupPercent,
      salesTableId,
      salesScreenId,
      kassaScreenId,
      saleFormId,
      saleNameFieldId: saleName,
      saleCompositionFieldId: saleComposition,
      saleCompositionTextFieldId: saleCompositionText,
      saleCostFieldId: saleCost,
      saleMarkupFieldId: saleMarkup,
      salePriceFieldId: salePrice,
      saleManualPriceFieldId: saleManualPrice,
      saleMarginFieldId: saleMargin,
      salePaymentFieldId: salePayment,
      saleDateFieldId: saleDate,
      saleSellerFieldId: saleSeller,
      ...(saleClientName ? { saleClientNameFieldId: saleClientName } : {}),
      ...(saleClientPhone ? { saleClientPhoneFieldId: saleClientPhone } : {}),
      paymentCash,
      paymentCard,
      paymentTransfer,
      clientsTableId,
      clientsScreenId,
      clientScreenId,
      accountOrdersScreenId,
      accountDatesScreenId,
      accountProfileScreenId,
      clientNameFieldId: clientName,
      clientPhoneFieldId: clientPhone,
      clientNoteFieldId: clientNote,
      clientDatesFieldId: clientDates,
      clientRecipientsFieldId: clientRecipients,
      clientRemindersFieldId: clientReminders,
      ordersTableId,
      storefrontScreenId,
      checkoutScreenId,
      orderSuccessScreenId,
      ordersScreenId,
      checkoutFormId,
      orderNumberFieldId: orderNumber,
      orderCreatedAtFieldId: orderCreatedAt,
      orderFulfillmentFieldId: orderFulfillment,
      orderDateFieldId: orderDate,
      orderSlotFieldId: orderSlot,
      orderClientNameFieldId: orderClientName,
      orderClientPhoneFieldId: orderClientPhone,
      orderRecipientOtherFieldId: orderRecipientOther,
      orderRecipientNameFieldId: orderRecipientName,
      orderRecipientPhoneFieldId: orderRecipientPhone,
      orderAddressFieldId: orderAddress,
      orderCardTextFieldId: orderCardText,
      orderPaymentFieldId: orderPayment,
      orderStatusFieldId: orderStatus,
      orderCartFieldId: orderCart,
      orderCompositionFieldId: orderComposition,
      orderTotalFieldId: orderTotal,
      ...(orderDeliveryFee ? { orderDeliveryFeeFieldId: orderDeliveryFee } : {}),
      orderSubmissionFieldId: orderSubmission,
      ...(orderStockTake ? { orderStockTakeFieldId: orderStockTake } : {}),
      ...(orderStatusHistory ? { orderStatusHistoryFieldId: orderStatusHistory } : {}),
      ...(orderPhoto ? { orderPhotoFieldId: orderPhoto } : {}),
      ...(orderPhotoToken ? { orderPhotoTokenFieldId: orderPhotoToken } : {}),
      ...(orderPhotoStatus ? { orderPhotoStatusFieldId: orderPhotoStatus } : {}),
      ...(orderPhotoComment ? { orderPhotoCommentFieldId: orderPhotoComment } : {}),
      ...(orderPhoto ? { orderPhotoFormId } : {}),
      ...(orderPhotoStatusSent ? { orderPhotoStatusSent } : {}),
      ...(orderPhotoStatusConfirmed ? { orderPhotoStatusConfirmed } : {}),
      ...(orderPhotoStatusChange ? { orderPhotoStatusChange } : {}),
      orderStatusNew,
      orderStatusCollecting,
      orderStatusReady,
      orderStatusInDelivery,
      orderStatusDone,
      orderStatusDelivered,
      orderStatusCancelled,
      orderFulfillmentDelivery,
      orderFulfillmentPickup,
      orderPaymentOnReceive,
      orderPaymentTransfer,
      todayScreenId,
      zeroAvailableMode: 'preorder',
      shopName: meta.name || 'Цветочный магазин',
      ...(itemRetailPrice ? { itemRetailPriceFieldId: itemRetailPrice } : {}),
      ...(itemStorefrontVisible ? { itemStorefrontVisibleFieldId: itemStorefrontVisible } : {}),
      ...(itemDescription ? { itemDescriptionFieldId: itemDescription } : {}),
      ...(itemArtKey ? { itemArtKeyFieldId: itemArtKey } : {}),
      ...(itemCatalogCategory ? { itemCatalogCategoryFieldId: itemCatalogCategory } : {}),
      ...(catalogEnabled ? { catalogScreenId, catalogProductScreenId, catalogCreateFormId, catalogEditFormId } : {}),
      deliveryScreenId,
      reportsScreenId,
      delivery: FLOWER_DELIVERY_DEFAULT,
      catalogCategories: FLOWER_CATALOG_BUILTIN,
      shopTagline: 'Свежие букеты с доставкой и самовывозом',
    },
  }
}
