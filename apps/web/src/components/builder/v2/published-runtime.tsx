'use client'
import {BuilderV2ScreenEnter} from './screen-enter'
import {BuilderV2EnterNavigation} from './enter-navigation'
import {useState,useEffect,useRef,useCallback,type ReactNode} from 'react'
import {usePublishedV2Back} from './use-published-back'
import {useRouter} from 'next/navigation'
import {inspectPublishedV2DeleteAction,submitPublishedV2DeleteAction,readPublishedV2DataAction,readPublishedV2RecordAction,inspectPublishedV2FormAction,submitPublishedV2FormAction,inspectPublishedV2ButtonAction,submitPublishedV2ButtonAction} from '@/app/builder-v2-published-actions'
import { settleReturnAppPaymentAction } from '@/app/app-payment-actions'
import { ToastProvider, useToast } from '@/components/ui'
import { loadFlowerAccountAction } from '@/app/flower-account-actions'
import { isClientOnlyActor } from '@/lib/app-v2-actor'
import type {loadPublishedV2Page} from '@/lib/builder-v2-published-page'
import {PublishedV2Context,type PublishedV2Transport} from './published-context'
import {AppV2Renderer} from './view'
import {BuilderV2AppFrame,BuilderV2Theme,BuilderV2Account} from './app-frame'
import {FlowerCabinetUser} from './flower-cabinet-chrome'
import {BuilderV2WorkflowNotice} from './workflow-feedback'
import { listShellScreen } from './list-shell'
import ui from './view.module.css'
import { builderV2InventoryPurchaseSection, builderV2RecordParent } from './collection-navigation'
import { BuilderV2OrderWorkbench } from './order-workbench'
import { builderV2HeaderProfile } from './record-presentation'
import { ConversationInbox, parseConversationTarget } from '@/components/runtime/conversation-inbox'
import { MESSAGES_SCREEN, v2MessagesOperator } from '@/lib/builder-v2-messages'
type Page=Extract<Awaited<ReturnType<typeof loadPublishedV2Page>>,{login:false}>
type Data=Omit<Page,'asOf'|'paymentsConnected'|'paymentsAvailable'> & {
  asOf?: number
  openCreate?: boolean
  paymentsConnected?: boolean
  paymentsAvailable?: boolean
  sectionId?: string
  statusFormId?: string
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  businessLinks?: any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  enter?: any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  buttons?: any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rowActions?: any
}
export function PublishedV2Runtime({data}:{data:Data}){
  return <ToastProvider><PublishedV2RuntimeBody data={data}/></ToastProvider>
}
function PublishedV2RuntimeBody({data}:{data:Data}){
  const toast=useToast()
  const router=useRouter(),{app,actor,revision,screenId,recordId,record,title,buttons,tables,rowActions,enter,openCreate}=data,slug=app.slug
  const messages=screenId===MESSAGES_SCREEN
  const page=app.screens.find(screen=>screen.id===screenId)!
  const [dataVersion,setDataVersion]=useState(0),[notice,setNotice]=useState(''),[headerAccessory,setHeaderAccessoryState]=useState<ReactNode>(null)
  const isClientOnly = isClientOnlyActor(actor)
  const [clientDisplayName, setClientDisplayName] = useState(() => (actor.name && actor.name.trim()) || '')
  useEffect(() => {
    if (!isClientOnly || !app.flower) return
    let cancelled = false
    void loadFlowerAccountAction(slug).then(result => {
      if (cancelled || !result.ok) return
      const name = result.data.name.trim()
      if (name) setClientDisplayName(name)
    })
    return () => { cancelled = true }
  }, [app.flower, isClientOnly, slug])
  const setHeaderAccessory=useCallback((node:ReactNode)=>setHeaderAccessoryState(node),[])
  const enterNavigation=useRef(new BuilderV2EnterNavigation()),scopeKey=JSON.stringify([screenId,recordId]),visit=useRef({key:'',id:''})
  if(visit.current.key!==scopeKey)visit.current={key:scopeKey,id:`enter_${crypto.randomUUID().replaceAll('-','')}`}
  const enterBlocked=enterNavigation.current.visit(scopeKey)
  // Clear notice on navigation. Header accessory is owned by the active screen
  // (OrderActionPanel cleanup); clearing it here races the child's mount effect.
  useEffect(()=>{setNotice('')},[screenId,recordId])
  // Возврат с ЮKassa: ?pay=<paymentId> → settle + тост.
  useEffect(()=>{
    if(typeof window==='undefined')return
    const url=new URL(window.location.href)
    const paymentId=url.searchParams.get('pay')
    if(!paymentId)return
    url.searchParams.delete('pay')
    window.history.replaceState(window.history.state, '', url.pathname+url.search)
    void settleReturnAppPaymentAction(paymentId).then(result=>{
      if(result.ok){toast.push(result.message,'ok');router.refresh()}
      else toast.push(result.error,'bad')
    })
  },[router,toast])
  const refresh=(message?:string)=>{if(message)setNotice(message);setDataVersion(value=>value+1);router.refresh()}
  const history=usePublishedV2Back(app,{screenId,recordId},router)
  const navigate=(nextScreen:string,rowId?:string,options?:{automatic?:boolean;replace?:boolean})=>{
    enterNavigation.current.prepare(Boolean(options?.automatic))
    history.beforeNavigate({screenId:nextScreen,recordId:rowId},options?.replace)
    const url=`/a/${encodeURIComponent(slug)}?screen=${encodeURIComponent(nextScreen)}${rowId?`&row=${encodeURIComponent(rowId)}`:''}`
    if(window.location.pathname+window.location.search===url)router.refresh()
    else if(options?.replace)router.replace(url)
    else router.push(url)
  }
  const transport:PublishedV2Transport={slug,revision,asOf:data.asOf,dataVersion,actor,inventory:app.inventory,rowAction:id=>rowActions[id],invalidate:message=>{setNotice(message);setDataVersion(value=>value+1)},readData:request=>readPublishedV2DataAction(slug,{...request,revision}),readRecord:request=>readPublishedV2RecordAction(slug,{...request,revision}),inspectForm:request=>inspectPublishedV2FormAction(slug,{...request,revision}),submitForm:request=>submitPublishedV2FormAction(slug,request),inspectButton:request=>inspectPublishedV2ButtonAction(slug,{...request,revision}),submitButton:request=>submitPublishedV2ButtonAction(slug,request),inspectDelete:request=>inspectPublishedV2DeleteAction(slug,{...request,revision}),submitDelete:request=>submitPublishedV2DeleteAction(slug,request),navigate,back:(fallback,options)=>{enterNavigation.current.prepare(Boolean(options?.automatic));history.back(fallback)},refresh,tableName:tableId=>tables.find(table=>table.id===tableId)?.name??'Таблица',buttonState:id=>buttons[id],setHeaderAccessory}
  const home=(app.homeScreenId?app.screens.find(screen=>screen.id===app.homeScreenId&&!screen.contextTableId)?.id:undefined)??app.screens.find(screen=>!screen.contextTableId)?.id
  const parent = builderV2RecordParent(app, screenId)
  const inventory = app.inventory
  const purchaseSection = builderV2InventoryPurchaseSection(app, screenId)
  const sectionId = data.sectionId ?? purchaseSection
  const suppliersHub = Boolean(inventory && (screenId === inventory.suppliersScreenId || screenId === inventory.createSupplierScreenId))
  const supplierCard = Boolean(inventory && screenId === inventory.supplierScreenId)
  const reorderHub = Boolean(inventory && screenId === inventory.reorderScreenId)
  const backTarget = supplierCard && inventory?.suppliersScreenId
    ? inventory.suppliersScreenId
    : sectionId ?? home
  const showBack = Boolean(backTarget && (page.contextTableId || suppliersHub || supplierCard || reorderHub))
  const shellList = !recordId && listShellScreen(app, screenId)
  const shopCatalog = Boolean(app.shop && screenId === app.shop.catalogScreenId)
  const shopBasket = Boolean(app.shop && screenId === app.shop.basketScreenId)
  const flowerClient = Boolean(app.flower && (
    screenId === app.flower.storefrontScreenId
    || screenId === app.flower.checkoutScreenId
    || screenId === app.flower.orderSuccessScreenId
  ))
  // Mockup: chrome is logo + pills + user only. List/detail H1s live in page content.
  const frameTitle = messages || shellList || shopCatalog || shopBasket || flowerClient || page.contextTableId || suppliersHub || supplierCard || reorderHub ? '' : title
  const operator = v2MessagesOperator(actor)
  return <PublishedV2Context.Provider value={transport}>
    <BuilderV2Theme as="main" app={app} className={`${ui.preview} ${ui.published}`}>
      <BuilderV2AppFrame
        fullScreen scrollKey={recordId ?? ''} app={app} screenId={screenId} sectionId={sectionId} title={frameTitle}
        profile={builderV2HeaderProfile(app, screenId, tables, record)}
        back={showBack ? () => { enterNavigation.current.prepare(); history.back(backTarget!) } : undefined}
        headerAction={isClientOnly && app.flower
          ? <FlowerCabinetUser name={clientDisplayName || actor.name} email={actor.email} />
          : <>{headerAccessory}<BuilderV2Account email={actor.email} authenticated={actor.authenticated} slug={slug} /></>}
        accountProfile={isClientOnly
          ? { name: clientDisplayName || (actor.name && actor.name.trim()) || actor.email || 'Клиент', role: 'Клиент' }
          : undefined}
        notice={<><BuilderV2WorkflowNotice appId={slug} />{notice && <p role="status" className={ui.context}>{notice}</p>}</>}
        onNavigate={id => navigate(id)}
      >
        {enter && !messages && <BuilderV2ScreenEnter key={visit.current.id} appId={app.id} slug={slug} scope={{ screenId, ...(recordId ? { recordId } : {}) }} initial={enter} automatic blocked={enterBlocked} requestId={visit.current.id} onDone={refresh} />}
        {messages
          ? <ConversationInbox key={`${app.id}:${actor.id ?? actor.email}`} slug={slug} operator={operator} initialTarget={parseConversationTarget(recordId ?? null)} onOpenRecord={item => {
            if (item.detailScreenId) navigate(item.detailScreenId, item.rowId)
          }} />
          : page.contextTableId && !recordId
            ? <p className={ui.hint}>Откройте запись из списка.</p>
            : <BuilderV2OrderWorkbench app={app} parent={parent} tables={tables} recordId={recordId} record={record} onOpen={id => navigate(screenId, id, { replace: true })}>
                <AppV2Renderer key={JSON.stringify([revision,actor,screenId,recordId,record])} live app={app} actor={actor} screenId={screenId} record={record} tables={tables} businessLinks={data.businessLinks} paymentsConnected={data.paymentsConnected} paymentsAvailable={data.paymentsAvailable} onNavigate={navigate} statusFormId={data.statusFormId} openCreate={Boolean(openCreate)} />
              </BuilderV2OrderWorkbench>}
      </BuilderV2AppFrame>
    </BuilderV2Theme>
  </PublishedV2Context.Provider>
}
