import { useMemo, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Pencil, TrendingUp } from 'lucide-react'
import { discountPercent, formatPrice } from '../../data/products'
import { GarmentArt } from '../GarmentArt'
import { dbError, type AdminProduct, type NoticeKind } from './types'

type OfferSalesProps = {
  client: SupabaseClient
  products: AdminProduct[]
  loading: boolean
  onReloadProducts: () => Promise<void> | void
  onCatalogChanged: () => void
  onNotify: (text: string, kind?: NoticeKind) => void
  onEditProduct: (product: AdminProduct) => void
}

export function OfferSales({
  client,
  products,
  loading,
  onReloadProducts,
  onCatalogChanged,
  onNotify,
  onEditProduct,
}: OfferSalesProps) {
  const [busyId, setBusyId] = useState<string | null>(null)

  const sortedProducts = useMemo(() => {
    return [...products].sort((a, b) => {
      const aFeatured = a.deal || a.oldPrice !== null ? 1 : 0
      const bFeatured = b.deal || b.oldPrice !== null ? 1 : 0
      return bFeatured - aFeatured || a.name.localeCompare(b.name, 'es')
    })
  }, [products])

  const onSaleCount = products.filter((product) => product.oldPrice !== null && product.oldPrice > product.price).length
  const dealCount = products.filter((product) => product.deal).length

  const toggleDeal = async (product: AdminProduct) => {
    setBusyId(product.id)
    try {
      const { error } = await client
        .from('vestia_products')
        .update({ deal: !product.deal })
        .eq('id', product.id)
        .select('id')
        .single()
      if (error) {
        onNotify(`No se pudo actualizar la oferta: ${dbError(error)}`, 'error')
        return
      }
      await onReloadProducts()
      onCatalogChanged()
      onNotify(product.deal ? 'Producto quitado de Ofertas.' : 'Producto agregado a Ofertas.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="admin-subsection">
      <div className="admin-stat-row">
        <div className="admin-mini-stat">
          <TrendingUp size={17} />
          <div>
            <strong>{onSaleCount}</strong>
            <span>productos con descuento</span>
          </div>
        </div>
        <div className="admin-mini-stat">
          <span className="admin-badge admin-badge--offer">Oferta</span>
          <div>
            <strong>{dealCount}</strong>
            <span>marcados en la sección Ofertas</span>
          </div>
        </div>
      </div>

      <p className="admin-hint">
        La marca <strong>En oferta</strong> muestra el producto en la sección de ofertas de la tienda. El porcentaje de
        descuento se calcula con el <strong>precio anterior</strong> que definas al editar el producto.
      </p>

      {loading ? (
        <div className="admin-empty">Cargando productos…</div>
      ) : sortedProducts.length === 0 ? (
        <div className="admin-empty">Aún no hay productos en el catálogo.</div>
      ) : (
        <div className="admin-offer-grid">
          {sortedProducts.map((product) => {
            const discount = discountPercent({ price: product.price, oldPrice: product.oldPrice ?? undefined })
            const busy = busyId === product.id
            return (
              <article className={`admin-offer-card${product.deal ? ' is-deal' : ''}`} key={product.id}>
                <div className="admin-offer-card__thumb" style={{ backgroundColor: product.tile }}>
                  {product.imageUrl ? (
                    <img src={product.imageUrl} alt="" loading="lazy" />
                  ) : (
                    <GarmentArt art={product.art} label="" />
                  )}
                </div>
                <div className="admin-offer-card__body">
                  <strong>{product.name}</strong>
                  <small>{product.category}</small>
                  <div className="admin-offer-card__prices">
                    <span>{formatPrice(product.price)}</span>
                    {product.oldPrice !== null && <s>{formatPrice(product.oldPrice)}</s>}
                    {discount > 0 && <em>-{discount}%</em>}
                  </div>
                  <label className="admin-switch">
                    <input
                      type="checkbox"
                      checked={product.deal}
                      onChange={() => { void toggleDeal(product) }}
                      disabled={busy}
                    />
                    <span className="admin-switch__track" aria-hidden="true" />
                    <span>{product.deal ? 'En Ofertas' : 'Sin marca de oferta'}</span>
                  </label>
                </div>
                <button type="button" className="admin-btn admin-btn--ghost admin-btn--sm" onClick={() => onEditProduct(product)}>
                  <Pencil size={15} /> Editar precio
                </button>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
