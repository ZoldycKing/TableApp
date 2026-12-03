'use client'

import { useEffect, useState } from 'react'
import type { AppV2, AppV2Actor } from '@tableapp/schema/app-v2'
import { BuilderV2Account, BuilderV2AppMark } from './app-frame'
import { ProtoIcon } from '../prototype/icons'
import {
  readFlowerBasket,
  subscribeFlowerBasket,
  type FlowerBasket,
} from '@/lib/flower-basket'
import { builderV2LogoUrl } from '@/lib/builder-v2-logo-types'
import { usePublishedV2 } from './published-context'
import ui from './view.module.css'

function useFlowerBasketCount(appId: string) {
  const [basket, setBasket] = useState<FlowerBasket>({ requestId: '', items: [] })
  useEffect(() => {
    setBasket(readFlowerBasket(appId))
    return subscribeFlowerBasket(appId, () => setBasket(readFlowerBasket(appId)))
  }, [appId])
  const count = basket.items.reduce((sum, item) => sum + item.qty, 0)
  return { basket, count }
}

/** Client storefront chrome: shop mark + name, account entry, cart badge — no owner sidebar. */
export function FlowerClientHeader({
  app,
  actor,
  onCart,
  onHome,
}: {
  app: AppV2
  actor?: AppV2Actor | null
  onCart?: () => void
  onHome?: () => void
}) {
  const flower = app.flower
  const published = usePublishedV2()
  const slug = published?.slug || app.slug
  const session = actor ?? published?.actor ?? null
  const { count } = useFlowerBasketCount(app.id)
  const shopName = flower?.shopName || app.name || 'Цветочный магазин'
  const logo = builderV2LogoUrl(app)
  const authenticated = Boolean(session?.authenticated)
  const goCabinet = () => {
    if (!flower?.accountOrdersScreenId) return
    if (published) published.navigate(flower.accountOrdersScreenId)
  }
  return (
    <header className={ui.flowerClientHeader} data-flower-client-header>
      <button
        type="button"
        className={ui.flowerClientBrand}
        onClick={onHome}
        aria-label={shopName}
      >
        <BuilderV2AppMark logo={logo} mark={app.appearance?.mark} name={shopName} accent={app.theme?.accent} size="sm" />
        <span>{shopName}</span>
      </button>
      <div className={ui.flowerClientTools}>
        <BuilderV2Account email={session?.email} authenticated={authenticated} slug={slug} />
        {authenticated && flower?.accountOrdersScreenId ? (
          <button
            type="button"
            className={ui.flowerClientCabinet}
            data-flower-account-entry
            aria-label="Кабинет"
            onClick={goCabinet}
          >
            <ProtoIcon name="user" size={16} />
            <span>Кабинет</span>
          </button>
        ) : null}
        {onCart ? (
          <button
            type="button"
            className={ui.flowerClientCart}
            data-flower-cart-open
            aria-label={count > 0 ? `Корзина, ${count}` : 'Корзина'}
            onClick={onCart}
          >
            <ProtoIcon name="gift" size={18} />
            <span>Корзина</span>
            {count > 0 ? <span className={ui.flowerClientCartBadge}>{count}</span> : null}
          </button>
        ) : null}
      </div>
    </header>
  )
}
