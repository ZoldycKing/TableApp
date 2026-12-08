import { describe, expect, it } from 'vitest'
import type { FieldType } from '@tableapp/schema'
import { canOpenAppV2Screen, validateAppV2, type AppV2Actor, type AppV2Catalog } from '@tableapp/schema/app-v2'
import { builderV2ClientCabinetNavIds, builderV2Menu } from '@/components/builder/v2/appearance'
import { validateAppV2Definition } from '@tableapp/schema/app-definition'
import { buildTemplate } from './build'
import { findTemplate } from './catalog'
import { builderV2SaveFormAction } from '../builder-v2-form-action'
import { buildFlowerV2App, hydrateFlowerBouquetRows, isFlowerTemplate } from './flower-v2'
import { isInventoryTemplate } from './inventory-v2'

const workspaceId = 'wsp_flower'

function installed() {
  const built = buildTemplate({ template: findTemplate('cvety')!, workspaceId })
  hydrateFlowerBouquetRows(built)
  const app = buildFlowerV2App(built, {
    id: 'app_flower',
    workspaceId,
    name: built.appName,
    slug: 'cvety',
    email: 'owner@example.invalid',
  })
  const catalog: AppV2Catalog = {
    workspaceId,
    tables: new Map(built.tables.map(table => [table.id, { workspaceId }])),
    fields: new Map(built.fields.map(field => [field.id, {
      tableId: field.tableId,
      type: field.type as FieldType,
      ...(field.type === 'relation' && typeof (field.options as { tableId?: unknown }).tableId === 'string'
        ? { relationTableId: (field.options as { tableId: string }).tableId }
        : {}),
    }])),
    views: new Map(built.views.map(view => [view.id, { tableId: view.tableId }])),
  }
  return { built, app, catalog }
}

describe('flower template v2 installation', () => {
  it('builds a publishable flower warehouse with multi-line receipt', () => {
    expect(isFlowerTemplate('cvety')).toBe(true)
    expect(isFlowerTemplate('sklad')).toBe(false)
    expect(isInventoryTemplate('cvety')).toBe(false)

    const { app, catalog, built } = installed()
    expect(validateAppV2(app, catalog)).toEqual([])
    expect(validateAppV2(app, catalog, { mode: 'publish' })).toEqual([])
    expect(validateAppV2Definition(app, catalog, { mode: 'publish' })).toEqual({ ok: true, app })

    expect(app.formatVersion).toBe(2)
    expect(app.inventory).toBeUndefined()
    expect(app.flower).toBeTruthy()
    expect(app.flower?.receiptsTableId).toBe(built.tables.find(t => t.name === 'Приёмки')!.id)
    expect(app.appearance?.mark).toBe('flowers')
    expect(app.roles.map(role => role.id)).toEqual(['owner', 'staff', 'client'])
    expect(app.authentication).toMatchObject({ mode: 'verified_email', defaultRoleId: 'client' })

    const sklad = app.screens.find(screen => screen.name === 'Склад цветка')
    const priemka = app.screens.find(screen => screen.name === 'Приёмка')
    const writeoffs = app.screens.find(screen => screen.name === 'Списания')
    const bouquets = app.screens.find(screen => screen.name === 'Букеты')
    const kassa = app.screens.find(screen => screen.name === 'Продажа в зале' || screen.name === 'Касса')
    const sales = app.screens.find(screen => screen.name === 'Продажи')
    const storefront = app.screens.find(screen => screen.name === 'Витрина')
    const checkout = app.screens.find(screen => screen.name === 'Оформление')
    const orderSuccess = app.screens.find(screen => screen.name === 'Заказ принят')
    const orders = app.screens.find(screen => screen.name === 'Заказы')
    const today = app.screens.find(screen => screen.name === 'Сегодня')
    expect(sklad).toBeTruthy()
    expect(priemka).toBeTruthy()
    expect(writeoffs).toBeTruthy()
    expect(bouquets).toBeTruthy()
    expect(kassa).toBeTruthy()
    expect(sales).toBeTruthy()
    expect(storefront).toBeTruthy()
    expect(checkout).toBeTruthy()
    expect(orderSuccess).toBeTruthy()
    expect(orders).toBeTruthy()
    expect(today).toBeTruthy()
    expect(app.homeScreenId).toBe(today!.id)
    expect(app.flower?.todayScreenId).toBe(today!.id)
    expect(app.flower?.orderStatusInDelivery).toBeTruthy()
    expect(app.flower?.orderStatusDone).toBeTruthy()
    expect(app.flower?.orderStockTakeFieldId).toBeTruthy()
    expect(today!.navigation).toBe(true)
    expect(sklad!.navigation).toBe(true)
    expect(priemka!.navigation).toBe(true)
    expect(writeoffs!.navigation).toBe(true)
    expect(bouquets!.navigation).toBe(true)
    expect(kassa!.navigation).toBe(true)
    expect(sales!.navigation).toBe(true)
    expect(storefront!.navigation).toBe(false)
    expect(checkout!.navigation).toBe(false)
    expect(orderSuccess!.navigation).toBe(false)
    expect(orders!.navigation).toBe(true)
    expect(storefront!.audience).toEqual({ kind: 'public' })
    expect(checkout!.audience).toEqual({ kind: 'public' })
    expect(writeoffs!.menuLabel).toBe('Списания')
    expect(writeoffs!.icon).toBe('trash')
    expect(bouquets!.menuLabel).toBe('Букеты')
    expect(bouquets!.icon).toBe('heart')
    expect(kassa!.menuLabel).toBe('Продажа в зале')
    expect(kassa!.icon).toBe('wallet')
    expect(sales!.menuLabel).toBe('Продажи')
    expect(sales!.icon).toBe('receipt')
    expect(storefront!.menuLabel).toBe('Букеты')
    expect(storefront!.icon).toBe('heart')
    expect(checkout!.menuLabel).toBe('Корзина')
    expect(checkout!.icon).toBe('clipboard')
    expect(orders!.menuLabel).toBe('Заказы')
    expect(orders!.icon).toBe('receipt')
    const clients = app.screens.find(screen => screen.name === 'Клиенты')
    expect(clients).toMatchObject({ menuLabel: 'Клиенты', icon: 'users', navigation: true })
    expect(app.flower?.clientsScreenId).toBe(clients!.id)
    const accountOrders = app.screens.find(screen => screen.name === 'Мои заказы')
    const accountDates = app.screens.find(screen => screen.name === 'Памятные даты')
    const accountProfile = app.screens.find(screen => screen.name === 'Профиль')
    expect(accountOrders).toMatchObject({
      menuLabel: 'Мои заказы',
      icon: 'receipt',
      navigation: true,
      audience: { kind: 'roles', roleIds: ['client'] },
      rootIds: [],
    })
    expect(accountDates).toMatchObject({
      menuLabel: 'Памятные даты',
      icon: 'calendar',
      navigation: true,
      audience: { kind: 'roles', roleIds: ['client'] },
      rootIds: [],
    })
    expect(accountProfile).toMatchObject({
      menuLabel: 'Профиль',
      icon: 'user',
      navigation: true,
      audience: { kind: 'roles', roleIds: ['client'] },
      rootIds: [],
    })
    expect(app.flower?.accountOrdersScreenId).toBe(accountOrders!.id)
    expect(app.flower?.accountDatesScreenId).toBe(accountDates!.id)
    expect(app.flower?.accountProfileScreenId).toBe(accountProfile!.id)
    expect(app.flower?.clientsTableId).toBeTruthy()
    expect(app.flower?.writeOffsScreenId).toBe(writeoffs!.id)
    expect(app.flower?.bouquetsScreenId).toBe(bouquets!.id)
    expect(app.flower?.kassaScreenId).toBe(kassa!.id)
    expect(app.flower?.salesScreenId).toBe(sales!.id)
    expect(app.flower?.storefrontScreenId).toBe(storefront!.id)
    expect(app.flower?.checkoutScreenId).toBe(checkout!.id)
    expect(app.flower?.orderSuccessScreenId).toBe(orderSuccess!.id)
    expect(app.flower?.ordersScreenId).toBe(orders!.id)

    const delivery = app.screens.find(screen => screen.name === 'Доставка')
    expect(delivery).toMatchObject({ menuLabel: 'Доставка', icon: 'truck', navigation: true, audience: { kind: 'roles', roleIds: ['owner', 'staff'] }, rootIds: [] })
    expect(app.flower?.deliveryScreenId).toBe(delivery!.id)
    const reports = app.screens.find(screen => screen.name === 'Отчёты')
    expect(reports).toMatchObject({ menuLabel: 'Отчёты', icon: 'chart', navigation: true, audience: { kind: 'roles', roleIds: ['owner', 'staff'] }, rootIds: [] })
    expect(app.flower?.reportsScreenId).toBe(reports!.id)

    const owner: AppV2Actor = { authenticated: true, id: 'owner', roleIds: ['owner'], email: 'owner@example.invalid', name: 'Owner', company: '' }
    const client: AppV2Actor = { authenticated: true, id: 'client', roleIds: ['client'], email: 'client@example.invalid', name: 'Client', company: '' }
    const clientCabinetIds = builderV2ClientCabinetNavIds(app)
    expect(clientCabinetIds.has(accountOrders!.id)).toBe(true)
    expect(clientCabinetIds.has(accountDates!.id)).toBe(true)
    expect(clientCabinetIds.has(accountProfile!.id)).toBe(true)
    // Same filter as BuilderV2AppFrame: audience + hard client-cabinet id guard for legacy seeds.
    const ownerNav = builderV2Menu(app)
      .filter(screen => !(clientCabinetIds.has(screen.id)) && canOpenAppV2Screen(app, owner, screen.id))
      .map(screen => screen.name)
    const clientNav = builderV2Menu(app).filter(screen => canOpenAppV2Screen(app, client, screen.id)).map(screen => screen.name)
    for (const name of ['Мои заказы', 'Памятные даты', 'Профиль'] as const) {
      expect(ownerNav).not.toContain(name)
      expect(clientNav).toContain(name)
    }
    expect(ownerNav).toContain('Отчёты')
    expect(ownerNav).toContain('Сегодня')
    expect(clientNav).not.toContain('Отчёты')
    expect(clientNav).not.toContain('Сегодня')

    const catalogScreen = app.screens.find(screen => screen.name === 'Товары')
    expect(catalogScreen).toMatchObject({ menuLabel: 'Товары', icon: 'tag', navigation: true, audience: { kind: 'roles', roleIds: ['owner', 'staff'] } })
    expect(app.flower?.catalogScreenId).toBe(catalogScreen!.id)
    const navNames = app.screens.filter(screen => screen.navigation).map(screen => screen.name)
    expect(navNames.indexOf('Товары')).toBe(navNames.indexOf('Букеты') + 1)
    expect(navNames.indexOf('Клиенты')).toBe(navNames.indexOf('Заказы') + 1)
    expect(navNames.indexOf('Отчёты')).toBe(navNames.indexOf('Доставка') + 1)
    const catalogNode = app.nodes.find(node => node.type === 'collection' && catalogScreen!.rootIds.includes(node.id))
    expect(catalogNode).toMatchObject({ type: 'collection', layout: 'cards' })
    const catalogSource = app.sources.find(source => source.id === (catalogNode as { sourceId: string }).sourceId)
    expect(catalogSource?.tableId).toBe(app.flower?.itemsTableId)
    const productScreen = app.screens.find(screen => screen.id === app.flower?.catalogProductScreenId)
    expect(productScreen).toMatchObject({ navigation: false, contextTableId: app.flower?.itemsTableId })
    expect(app.nodes.find(node => node.id === app.flower?.catalogCreateFormId)).toMatchObject({ type: 'form', mode: 'create' })
    expect(app.nodes.find(node => node.id === app.flower?.catalogEditFormId)).toMatchObject({ type: 'form', mode: 'edit' })
    expect(catalogScreen!.rootIds).toContain(app.flower!.catalogCreateFormId)
    expect(productScreen!.rootIds).toContain(app.flower!.catalogEditFormId)
    expect(app.flower?.bouquetsTableId).toBe(built.tables.find(t => t.name === 'Букеты')!.id)
    expect(app.flower?.salesTableId).toBe(built.tables.find(t => t.name === 'Продажи')!.id)
    expect(app.flower?.ordersTableId).toBe(built.tables.find(t => t.name === 'Заказы')!.id)
    expect(app.flower?.defaultMarkupPercent).toBe(100)
    expect(app.flower?.typeSale).toBeTruthy()
    expect(app.flower?.paymentCash).toBeTruthy()
    expect(app.flower?.zeroAvailableMode).toBe('preorder')
    expect(app.flower?.orderStatusNew).toBeTruthy()
    expect(app.flower?.orderFulfillmentDelivery).toBeTruthy()
    expect(app.flower?.orderPaymentOnReceive).toBeTruthy()
    expect(app.flower?.flowerFreshMaxDays).toBe(7)
    expect(app.flower?.greenSoonMaxDays).toBe(10)

    const primary = app.nodes.find(node => node.type === 'button' && node.label === 'Приёмка')
    expect(primary).toMatchObject({ variant: 'primary' })
    expect(sklad!.rootIds).toContain(primary!.id)
    const writeOffButton = app.nodes.find(node => node.type === 'button' && node.label === 'Списать')
    expect(writeOffButton).toMatchObject({ variant: 'primary' })
    expect(sklad!.rootIds).not.toContain(writeOffButton!.id)
    expect(writeoffs!.rootIds).toContain(writeOffButton!.id)
    expect(sklad!.rootIds).not.toContain(app.flower!.writeOffFormId)
    expect(writeoffs!.rootIds).toContain(app.flower!.writeOffFormId)
    const bouquetButton = app.nodes.find(node => node.type === 'button' && node.label === 'Новый букет')
    expect(bouquetButton).toMatchObject({ variant: 'primary' })
    expect(bouquets!.rootIds).toContain(bouquetButton!.id)
    expect(bouquets!.rootIds).toContain(app.flower!.bouquetFormId)

    const writeOffForm = app.nodes.find(node => node.type === 'form' && node.name === 'Списание')
    expect(writeOffForm).toMatchObject({ type: 'form', mode: 'create', submitLabel: 'Списать', tableId: app.flower!.movementsTableId })
    expect(writeOffForm && writeOffForm.type === 'form' ? builderV2SaveFormAction(app, writeOffForm) : null).toBeTruthy()
    const saveWriteOff = app.workflows.find(flow => flow.id === (writeOffForm && writeOffForm.type === 'form' ? writeOffForm.events.submit : null))
    expect(saveWriteOff?.steps.some(step => step.type === 'create_flower_writeoff')).toBe(true)

    const bouquetForm = app.nodes.find(node => node.type === 'form' && node.name === 'Букет')
    expect(bouquetForm).toMatchObject({ type: 'form', mode: 'create', submitLabel: 'Сохранить букет', tableId: app.flower!.bouquetsTableId })
    expect(bouquetForm && bouquetForm.type === 'form' ? builderV2SaveFormAction(app, bouquetForm) : null).toBeTruthy()
    const saveBouquet = app.workflows.find(flow => flow.id === (bouquetForm && bouquetForm.type === 'form' ? bouquetForm.events.submit : null))
    expect(saveBouquet?.steps.some(step => step.type === 'create_flower_bouquet' && step.tableId === app.flower!.bouquetsTableId)).toBe(true)

    const saleForm = app.nodes.find(node => node.type === 'form' && (node.name === 'Продажа в зале' || node.name === 'Касса'))
    expect(saleForm).toMatchObject({ type: 'form', mode: 'create', submitLabel: 'Продать', tableId: app.flower!.salesTableId })
    expect(kassa!.rootIds[0]).toBe(saleForm!.id)
    expect(kassa!.rootIds.length).toBeGreaterThanOrEqual(1)
    expect(saleForm && saleForm.type === 'form' ? builderV2SaveFormAction(app, saleForm) : null).toBeTruthy()
    const saveSale = app.workflows.find(flow => flow.id === (saleForm && saleForm.type === 'form' ? saleForm.events.submit : null))
    expect(saveSale?.steps.some(step => step.type === 'create_flower_sale' && step.tableId === app.flower!.salesTableId)).toBe(true)
    expect(sales!.rootIds).toContain(app.nodes.find(node => node.type === 'collection' && node.name === 'Продажи')!.id)

    const checkoutForm = app.nodes.find(node => node.type === 'form' && node.name === 'Оформление')
    expect(checkoutForm).toMatchObject({ type: 'form', mode: 'create', submitLabel: 'Оформить заказ', tableId: app.flower!.ordersTableId })
    expect(checkout!.rootIds).toEqual([checkoutForm!.id])
    expect(checkoutForm && checkoutForm.type === 'form' ? builderV2SaveFormAction(app, checkoutForm) : null).toBeTruthy()
    const placeFlowerOrder = app.workflows.find(flow => flow.id === (checkoutForm && checkoutForm.type === 'form' ? checkoutForm.events.submit : null))
    expect(placeFlowerOrder?.steps.some(step => step.type === 'place_flower_order' && step.tableId === app.flower!.ordersTableId)).toBe(true)
    expect(placeFlowerOrder?.steps.some(step => step.type === 'notify')).toBe(true)
    expect(placeFlowerOrder?.steps.some(step => step.type === 'open_screen' && step.screenId === orderSuccess!.id)).toBe(true)
    expect(storefront!.rootIds).toContain(app.nodes.find(node => node.type === 'collection' && node.name === 'Витрина')!.id)
    expect(orders!.rootIds).toContain(app.nodes.find(node => node.type === 'collection' && node.name === 'Заказы')!.id)
    const storefrontCatalog = app.nodes.find(node => node.type === 'collection' && node.name === 'Витрина')
    expect(storefrontCatalog).toMatchObject({ type: 'collection', layout: 'catalog' })

    const itemsTable = built.tables.find(t => t.name === 'Номенклатура')!
    const freshness = built.fields.find(field => field.tableId === itemsTable.id && field.name === 'Свежесть')!
    const stock = built.fields.find(field => field.tableId === itemsTable.id && field.name === 'Остаток')!
    const freshnessChoices = (freshness.options as { choices?: { name: string }[] }).choices?.map(choice => choice.name)
    expect(freshnessChoices).toEqual(['Свежий', 'Скоро продать', 'Списать'])
    expect((freshness.options as { defaultChoiceId?: string }).defaultChoiceId).toBeUndefined()

    const collection = app.nodes.find(node => node.type === 'collection' && node.name === 'Номенклатура')
    expect(collection).toMatchObject({
      type: 'collection',
      layout: 'list',
      statusFieldId: freshness.id,
      subtitleFieldId: freshness.id,
      cardDetailFieldId: stock.id,
      itemIds: [],
    })

    const form = app.nodes.find(node => node.type === 'form' && node.name === 'Приёмка')
    expect(form).toMatchObject({ type: 'form', mode: 'create', submitLabel: 'Провести приёмку', tableId: app.flower!.receiptsTableId })
    expect(priemka!.rootIds).toEqual([form!.id])
    expect(form && form.type === 'form' ? builderV2SaveFormAction(app, form) : null).toBeTruthy()
    const supplierInput = app.nodes.find(node => node.type === 'input' && node.label === 'Поставщик')
    expect(supplierInput).toMatchObject({ type: 'input', required: false })
    const dateInput = app.nodes.find(node => node.type === 'input' && node.label === 'Дата')
    expect(dateInput).toMatchObject({ type: 'input', required: true, initialValue: { kind: 'literal', value: '2026-12-02' } })
    const payloadInput = app.nodes.find(node => node.type === 'input' && node.label === 'Состав')
    expect(payloadInput).toMatchObject({ type: 'input', required: true, fieldId: app.flower!.receiptPayloadFieldId })

    const save = app.workflows.find(flow => flow.id === (form && form.type === 'form' ? form.events.submit : null))
    expect(save?.steps.some(step => step.type === 'create_flower_receipt' && step.tableId === app.flower!.receiptsTableId)).toBe(true)
    expect(save?.steps.some(step => step.type === 'notify')).toBe(true)
    expect(save?.steps.some(step => step.type === 'open_screen' && step.screenId === sklad!.id)).toBe(true)

    expect(built.tables.map(table => table.name)).toEqual(['Номенклатура', 'Партии', 'Движения', 'Приёмки', 'Букеты', 'Продажи', 'Заказы', 'Клиенты'])
    expect(built.rows.filter(row => row.tableId === built.tables.find(t => t.name === 'Клиенты')!.id).length).toBe(12)
    expect(built.rows.filter(row => row.tableId === itemsTable.id).length).toBe(54)
    expect(built.rows.filter(row => row.tableId === built.tables.find(t => t.name === 'Партии')!.id).length).toBe(55)
    expect(app.flower?.itemBarcodeFieldId).toBeTruthy()
    expect(built.fields.some(field => field.tableId === itemsTable.id && field.name === 'Штрихкод')).toBe(true)
    expect(built.rows.filter(row => row.tableId === built.tables.find(t => t.name === 'Приёмки')!.id).length).toBe(0)
    expect(built.rows.filter(row => row.tableId === built.tables.find(t => t.name === 'Продажи')!.id).length).toBeGreaterThanOrEqual(30)
    const bouquetsTable = built.tables.find(t => t.name === 'Букеты')!
    const bouquetRows = built.rows.filter(row => row.tableId === bouquetsTable.id)
    expect(bouquetRows.length).toBe(5)
    const compositionField = built.fields.find(field => field.tableId === bouquetsTable.id && field.name === 'Состав JSON')!
    const sample = JSON.parse(String(bouquetRows[0]!.data[compositionField.id])) as { lines: { itemId?: string; name?: string; qty: number }[] }
    expect(sample.lines.every(line => Boolean(line.itemId))).toBe(true)

    const orderPolicy = app.policy.tables.find(entry => entry.tableId === app.flower!.ordersTableId)
    const publicOrderGrant = orderPolicy?.grants.find(entry => entry.audience.kind === 'public')
    expect(publicOrderGrant?.read?.fieldIds).toEqual(expect.arrayContaining([
      app.flower!.orderNumberFieldId,
      app.flower!.orderDateFieldId,
      app.flower!.orderSlotFieldId,
      app.flower!.orderTotalFieldId,
      app.flower!.orderStatusFieldId,
      app.flower!.orderCompositionFieldId,
      app.flower!.orderClientNameFieldId,
    ]))
    expect(publicOrderGrant?.read?.fieldIds).not.toContain(app.flower!.orderClientPhoneFieldId)
    expect(publicOrderGrant?.read?.fieldIds).not.toContain(app.flower!.orderAddressFieldId)
    expect(publicOrderGrant?.read?.fieldIds).not.toContain(app.flower!.orderCartFieldId)
    expect(publicOrderGrant?.read?.fieldIds).not.toContain(app.flower!.orderCardTextFieldId)
  })
})
