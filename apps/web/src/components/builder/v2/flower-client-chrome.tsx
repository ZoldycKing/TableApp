'use client'

import { useEffect, useState } from 'react'
import type { AppV2, AppV2Actor } from '@tableapp/schema/app-v2'
import { BuilderV2AppMark } from './app-frame'
import { ProtoIcon } from '../prototype/icons'
import { Avatar } from '@/components/ui/avatar'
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

function displayName(actor: AppV2Actor | null | undefined) {
  const name = String(actor?.name || '').trim()
  if (name) return name.split(/\s+/)[0] || name
  const email = String(actor?.email || '').trim()
  if (!email) return 'Кабинет'
  const local = email.split('@')[0] || email
  return local.length > 18 ? `${local.slice(0, 16)}…` : local
}

/** Client storefront chrome: shop mark + name, one account entry, cart badge — no owner sidebar. */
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
    if (published) {
      published.navigate(flower.accountOrdersScreenId)
      return
    }
    window.location.href = `/a/${encodeURIComponent(slug)}?screen=${encodeURIComponent(flower.accountOrdersScreenId)}`
  }
  const goLogin = () => {
    window.location.href = `/a/${encodeURIComponent(slug)}?login=1`
  }
  const label = displayName(session)

  return (
    <header className={ui.flowerClientHeader} data-flower-client-header>
      <button
        type="button"
        className={ui.flowerClientBrand}
        onClick={onHome}
        aria-label={shopName}
      >
        <BuilderV2AppMark logo={logo} mark={app.appearance?.mark} name={shopName} accent={app.theme?.accent} size="sm" />
        <span className={ui.flowerClientBrandText}>{shopName}</span>
      </button>
      <div className={ui.flowerClientTools}>
        {authenticated && flower?.accountOrdersScreenId ? (
          <button
            type="button"
            className={ui.flowerClientCabinet}
            data-flower-account-entry
            data-authenticated=""
            aria-label={`Кабинет, ${label}`}
            onClick={goCabinet}
          >
            <Avatar
              id={session?.email || label}
              label={label}
              size={40}
              className={ui.flowerClientAvatar}
            />
            <span className={ui.flowerClientCabinetLabel}>{label}</span>
          </button>
        ) : (
          <button
            type="button"
            className={ui.flowerClientCabinet}
            data-flower-account-entry
            data-guest=""
            aria-label="Войти"
            onClick={goLogin}
          >
            <ProtoIcon name="user" size={18} />
            <span className={ui.flowerClientCabinetLabel}>Войти</span>
          </button>
        )}
        {onCart ? (
          <button
            type="button"
            className={ui.flowerClientCart}
            data-flower-cart-open
            aria-label={count > 0 ? `Корзина, ${count}` : 'Корзина'}
            onClick={onCart}
          >
            <ProtoIcon name="gift" size={18} />
            <span className={ui.flowerClientCartLabel}>Корзина</span>
            {count > 0 ? <span className={ui.flowerClientCartBadge}>{count}</span> : null}
          </button>
        ) : null}
      </div>
    </header>
  )
}
