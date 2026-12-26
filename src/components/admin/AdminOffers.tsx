import type { SupabaseClient } from '@supabase/supabase-js'
import { useState } from 'react'
import { Megaphone, Tag, TrendingUp } from 'lucide-react'
import { CampaignPanel } from './CampaignPanel'
import { CouponsPanel } from './CouponsPanel'
import { OfferSales } from './OfferSales'
import type { AdminCoupon, AdminProduct, AdminSubscriber, NoticeKind } from './types'

type OfferTab = 'sales' | 'coupons' | 'campaign'

type AdminOffersProps = {
  client: SupabaseClient
  products: AdminProduct[]
  coupons: AdminCoupon[]
  subscribers: AdminSubscriber[]
  loading: boolean
  onReloadProducts: () => Promise<void> | void
  onReloadCoupons: () => Promise<void> | void
  onCatalogChanged: () => void
  onNotify: (text: string, kind?: NoticeKind) => void
  onEditProduct: (product: AdminProduct) => void
}

const OFFER_TABS: { id: OfferTab; label: string; icon: typeof TrendingUp }[] = [
  { id: 'sales', label: 'Productos en oferta', icon: TrendingUp },
  { id: 'coupons', label: 'Cupones', icon: Tag },
  { id: 'campaign', label: 'Campaña por correo', icon: Megaphone },
]

export function AdminOffers({
  client,
  products,
  coupons,
  subscribers,
  loading,
  onReloadProducts,
  onReloadCoupons,
  onCatalogChanged,
  onNotify,
  onEditProduct,
}: AdminOffersProps) {
  const [offerTab, setOfferTab] = useState<OfferTab>('sales')

  return (
    <section className="admin-section" aria-labelledby="admin-offers-title">
      <div className="admin-section__head">
        <div>
          <span className="admin-eyebrow">Marketing</span>
          <h1 id="admin-offers-title">Ofertas</h1>
          <p>Gestiona descuentos del catálogo, cupones y campañas para tus suscriptores.</p>
        </div>
      </div>

      <div className="admin-segment" role="tablist" aria-label="Secciones de ofertas">
        {OFFER_TABS.map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={offerTab === item.id}
              className={offerTab === item.id ? 'is-active' : ''}
              onClick={() => setOfferTab(item.id)}
            >
              <Icon size={16} />
              {item.label}
            </button>
          )
        })}
      </div>

      {offerTab === 'sales' && (
        <OfferSales
          client={client}
          products={products}
          loading={loading}
          onReloadProducts={onReloadProducts}
          onCatalogChanged={onCatalogChanged}
          onNotify={onNotify}
          onEditProduct={onEditProduct}
        />
      )}
      {offerTab === 'coupons' && (
        <CouponsPanel
          client={client}
          coupons={coupons}
          loading={loading}
          onReloadCoupons={onReloadCoupons}
          onNotify={onNotify}
        />
      )}
      {offerTab === 'campaign' && (
        <CampaignPanel
          client={client}
          coupons={coupons}
          subscribers={subscribers}
          onNotify={onNotify}
        />
      )}
    </section>
  )
}
