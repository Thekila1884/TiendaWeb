import { useMemo } from 'react'
import {
  ArrowRight,
  ClipboardList,
  DollarSign,
  Megaphone,
  Package,
  Pencil,
  Plus,
  Tag,
  TrendingUp,
  Truck,
  Users,
} from 'lucide-react'
import { formatPrice } from '../../data/products'
import type { StoreSettings } from '../../lib/supabase'
import {
  ORDER_STATUS_LABELS,
  formatDateTime,
  type AdminCoupon,
  type AdminOrder,
  type AdminProduct,
  type AdminSubscriber,
  type AdminTab,
} from './types'

type AdminOverviewProps = {
  userName: string
  products: AdminProduct[]
  orders: AdminOrder[]
  coupons: AdminCoupon[]
  subscribers: AdminSubscriber[]
  settings: StoreSettings
  loading: boolean
  onNavigate: (tab: AdminTab) => void
  onNewProduct: () => void
  onEditProduct: (product: AdminProduct) => void
}

export function AdminOverview({
  userName,
  products,
  orders,
  coupons,
  subscribers,
  settings,
  loading,
  onNavigate,
  onNewProduct,
  onEditProduct,
}: AdminOverviewProps) {
  const metrics = useMemo(() => {
    const activeProducts = products.filter((product) => product.isActive)
    const deals = activeProducts.filter((product) => product.deal)
    const lowStock = activeProducts
      .filter((product) => product.stockLeft !== null && product.stockLeft <= 5)
      .sort((a, b) => (a.stockLeft ?? 0) - (b.stockLeft ?? 0))
    const openOrders = orders.filter((order) => order.status !== 'delivered' && order.status !== 'cancelled')
    const pendingOrders = orders.filter((order) => order.status === 'pending')
    const validOrders = orders.filter((order) => order.status !== 'cancelled')
    const sales = validOrders.reduce((sum, order) => sum + order.total, 0)
    const toCollect = openOrders
      .filter((order) => order.paymentStatus !== 'paid')
      .reduce((sum, order) => sum + order.total, 0)
    const activeSubscribers = subscribers.filter((subscriber) => subscriber.status === 'subscribed')
    const activeCoupons = coupons.filter((coupon) => coupon.active)
    return {
      activeProducts,
      deals,
      lowStock,
      openOrders,
      pendingOrders,
      sales,
      toCollect,
      activeSubscribers,
      activeCoupons,
      recentOrders: orders.slice(0, 5),
    }
  }, [products, orders, coupons, subscribers])

  if (loading) {
    return (
      <section className="admin-section" aria-label="Resumen">
        <div className="admin-empty">Cargando el resumen de la tienda…</div>
      </section>
    )
  }

  return (
    <section className="admin-section" aria-labelledby="admin-overview-title">
      <div className="admin-section__head">
        <div>
          <span className="admin-eyebrow">Panel de administración</span>
          <h1 id="admin-overview-title">Hola, {userName.split(' ')[0]}</h1>
          <p>Este es el estado actual de Vestia. Los cambios que hagas aquí se guardan directo en la tienda.</p>
        </div>
        <div className="admin-overview__actions">
          <button type="button" className="admin-btn admin-btn--ghost" onClick={() => onNavigate('orders')}>
            <ClipboardList size={16} /> Ver pedidos
          </button>
          <button type="button" className="admin-btn admin-btn--primary" onClick={onNewProduct}>
            <Plus size={16} /> Nuevo producto
          </button>
        </div>
      </div>

      <div className="admin-stats">
        <button type="button" className="admin-stat" onClick={() => onNavigate('orders')}>
          <span className="admin-stat__icon admin-stat__icon--green"><DollarSign size={19} /></span>
          <span className="admin-stat__copy">
            <small>Ventas registradas</small>
            <strong>{formatPrice(metrics.sales)}</strong>
            <span>{orders.length} pedido{orders.length === 1 ? '' : 's'} en total</span>
          </span>
        </button>
        <button type="button" className="admin-stat" onClick={() => onNavigate('orders')}>
          <span className="admin-stat__icon admin-stat__icon--orange"><Truck size={19} /></span>
          <span className="admin-stat__copy">
            <small>Por cobrar contra entrega</small>
            <strong>{formatPrice(metrics.toCollect)}</strong>
            <span>{metrics.openOrders.length} pedido{metrics.openOrders.length === 1 ? '' : 's'} abierto{metrics.openOrders.length === 1 ? '' : 's'} · {metrics.pendingOrders.length} pendiente{metrics.pendingOrders.length === 1 ? '' : 's'}</span>
          </span>
        </button>
        <button type="button" className="admin-stat" onClick={() => onNavigate('products')}>
          <span className="admin-stat__icon admin-stat__icon--blue"><Package size={19} /></span>
          <span className="admin-stat__copy">
            <small>Catálogo activo</small>
            <strong>{metrics.activeProducts.length} <em>de {products.length}</em></strong>
            <span>{metrics.deals.length} en Ofertas · {metrics.lowStock.length} con stock bajo</span>
          </span>
        </button>
        <button type="button" className="admin-stat" onClick={() => onNavigate('newsletter')}>
          <span className="admin-stat__icon admin-stat__icon--yellow"><Users size={19} /></span>
          <span className="admin-stat__copy">
            <small>Suscriptores activos</small>
            <strong>{metrics.activeSubscribers.length}</strong>
            <span>{subscribers.length} correo{subscribers.length === 1 ? '' : 's'} en la lista</span>
          </span>
        </button>
      </div>

      <div className="admin-overview-grid">
        <section className="admin-panel-card">
          <div className="admin-panel-card__head">
            <div>
              <h2>Pedidos recientes</h2>
              <p>Últimos pedidos recibidos en la tienda.</p>
            </div>
            <button type="button" className="admin-text-link" onClick={() => onNavigate('orders')}>
              Ver todos <ArrowRight size={15} />
            </button>
          </div>
          {metrics.recentOrders.length === 0 ? (
            <div className="admin-empty admin-empty--compact">
              <strong>Aún no hay pedidos.</strong>
              <span>Cuando un cliente compre, verás su pedido aquí.</span>
            </div>
          ) : (
            <ul className="admin-overview-orders">
              {metrics.recentOrders.map((order) => (
                <li key={order.id}>
                  <div>
                    <strong>{order.number}</strong>
                    <small>{order.customerName} · {formatDateTime(order.createdAt)}</small>
                  </div>
                  <div className="admin-overview-orders__meta">
                    <strong>{formatPrice(order.total)}</strong>
                    <span className={`admin-badge admin-badge--status admin-badge--status-${order.status}`}>
                      {ORDER_STATUS_LABELS[order.status] ?? order.status}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="admin-panel-card">
          <div className="admin-panel-card__head">
            <div>
              <h2>Stock bajo</h2>
              <p>Productos activos con 5 unidades o menos.</p>
            </div>
            <button type="button" className="admin-text-link" onClick={() => onNavigate('products')}>
              Catálogo <ArrowRight size={15} />
            </button>
          </div>
          {metrics.lowStock.length === 0 ? (
            <div className="admin-empty admin-empty--compact">
              <strong>Sin alertas de stock.</strong>
              <span>Los productos sin stock definido se consideran disponibles.</span>
            </div>
          ) : (
            <ul className="admin-overview-stock">
              {metrics.lowStock.slice(0, 6).map((product) => (
                <li key={product.id}>
                  <div>
                    <strong>{product.name}</strong>
                    <small>{product.category} · {formatPrice(product.price)}</small>
                  </div>
                  <span className={`admin-badge ${product.stockLeft === 0 ? 'admin-badge--danger' : 'admin-badge--warn'}`}>
                    {product.stockLeft === 0 ? 'Agotado' : `${product.stockLeft} uds.`}
                  </span>
                  <button
                    type="button"
                    className="admin-icon-btn"
                    onClick={() => onEditProduct(product)}
                    aria-label={`Editar ${product.name}`}
                    title="Editar producto"
                  >
                    <Pencil size={15} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="admin-overview-grid admin-overview-grid--three">
        <button type="button" className="admin-quick-card" onClick={() => onNavigate('offers')}>
          <span className="admin-stat__icon admin-stat__icon--orange"><TrendingUp size={19} /></span>
          <strong>Ofertas y promociones</strong>
          <small>{metrics.deals.length} producto{metrics.deals.length === 1 ? '' : 's'} en Ofertas · {metrics.activeCoupons.length} cupón{metrics.activeCoupons.length === 1 ? '' : 'es'} activo{metrics.activeCoupons.length === 1 ? '' : 's'}</small>
          <span className="admin-text-link">Gestionar ofertas <ArrowRight size={15} /></span>
        </button>
        <button type="button" className="admin-quick-card" onClick={() => onNavigate('settings')}>
          <span className="admin-stat__icon admin-stat__icon--green"><Truck size={19} /></span>
          <strong>Envío en Panamá</strong>
          <small>
            {settings.freeShippingFrom > 0
              ? `Gratis desde ${formatPrice(settings.freeShippingFrom)} · si no, ${formatPrice(settings.shippingCost)}`
              : 'Envío gratis en todos los pedidos'}
          </small>
          <span className="admin-text-link">Editar envíos <ArrowRight size={15} /></span>
        </button>
        <button type="button" className="admin-quick-card" onClick={() => onNavigate('offers')}>
          <span className="admin-stat__icon admin-stat__icon--yellow"><Megaphone size={19} /></span>
          <strong>Campaña por correo</strong>
          <small>Escribe a {metrics.activeSubscribers.length} suscriptor{metrics.activeSubscribers.length === 1 ? '' : 'es'} activo{metrics.activeSubscribers.length === 1 ? '' : 's'}.</small>
          <span className="admin-text-link">Crear campaña <ArrowRight size={15} /></span>
        </button>
      </div>

      <div className="admin-callout">
        <Tag size={17} aria-hidden="true" />
        <div>
          <strong>Los cupones siguen desactivados en la tienda.</strong>
          <p>
            Puedes crear y editar códigos en Ofertas → Cupones, pero la bolsa no muestra el campo de cupón por ahora.
            Cuando decidas activarlos, avísame para habilitar el campo en el checkout.
          </p>
        </div>
      </div>
    </section>
  )
}
