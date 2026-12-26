import { useCallback, useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ClipboardList,
  Info,
  LayoutDashboard,
  Megaphone,
  Package,
  ShieldCheck,
  Truck,
  Users,
  X,
} from 'lucide-react'
import type { AuthUser, StoreSettings, StoreSettingsRow } from '../../lib/supabase'
import { mapSettingsRow } from '../../lib/supabase'
import { AdminNewsletter } from './AdminNewsletter'
import { AdminOffers } from './AdminOffers'
import { AdminOrders } from './AdminOrders'
import { AdminOverview } from './AdminOverview'
import { AdminProducts } from './AdminProducts'
import { AdminSettings } from './AdminSettings'
import {
  mapAdminCoupon,
  mapAdminOrder,
  mapAdminProduct,
  mapAdminSubscriber,
  type AdminCoupon,
  type AdminCouponRow,
  type AdminOrder,
  type AdminOrderRow,
  type AdminProduct,
  type AdminProductRow,
  type AdminSubscriber,
  type AdminSubscriberRow,
  type AdminTab,
  type Notice,
  type NoticeKind,
} from './types'

type AdminPanelProps = {
  client: SupabaseClient
  user: AuthUser
  settings: StoreSettings
  onSettingsChange: (settings: StoreSettings) => void
  onCatalogChanged: () => void
  onClose: () => void
}

type ProductEditRequest = { product: AdminProduct | null; nonce: number }

const TABS: { id: AdminTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Resumen', icon: LayoutDashboard },
  { id: 'products', label: 'Productos', icon: Package },
  { id: 'offers', label: 'Ofertas', icon: Megaphone },
  { id: 'orders', label: 'Pedidos', icon: ClipboardList },
  { id: 'settings', label: 'Envíos', icon: Truck },
  { id: 'newsletter', label: 'Suscriptores', icon: Users },
]

const PRODUCT_COLUMNS =
  'id,name,category,price,old_price,rating,reviews,art,tile,description,colors,sizes,deal,stock_left,collection,image_url,sort_order,is_active'
const ORDER_COLUMNS =
  'id,number,status,payment_status,customer_name,customer_email,customer_phone,province,district,corregimiento,address,reference,notes,subtotal,discount,coupon_code,shipping,total,created_at,confirmation_email_sent_at,order_items:vestia_order_items(id,product_id,name,variant,size,color,qty,unit_price,line_total)'
const SUBSCRIBER_COLUMNS = 'id,email,source,status,subscribed_at,unsubscribed_at,welcome_email_sent_at'

function firstErrorMessage(messages: string[]) {
  return messages.length > 0 ? `No se pudieron cargar todos los datos: ${messages.join(' · ')}` : null
}

export function AdminPanel({
  client,
  user,
  settings,
  onSettingsChange,
  onCatalogChanged,
  onClose,
}: AdminPanelProps) {
  const [tab, setTab] = useState<AdminTab>('overview')
  const [products, setProducts] = useState<AdminProduct[]>([])
  const [coupons, setCoupons] = useState<AdminCoupon[]>([])
  const [orders, setOrders] = useState<AdminOrder[]>([])
  const [subscribers, setSubscribers] = useState<AdminSubscriber[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [productEditRequest, setProductEditRequest] = useState<ProductEditRequest | null>(null)
  const noticeTimer = useRef<number | undefined>(undefined)
  const editNonce = useRef(0)

  const notify = useCallback((text: string, kind: NoticeKind = 'ok') => {
    setNotice({ kind, text })
    window.clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setNotice(null), 4600)
  }, [])

  useEffect(() => {
    return () => window.clearTimeout(noticeTimer.current)
  }, [])

  const openProductEditor = useCallback((product: AdminProduct | null) => {
    editNonce.current += 1
    setProductEditRequest({ product, nonce: editNonce.current })
  }, [])

  const reloadProducts = useCallback(async () => {
    const { data, error } = await client
      .from('vestia_products')
      .select(PRODUCT_COLUMNS)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true })
    if (error) {
      setLoadError(`No se pudieron cargar los productos: ${error.message}`)
      return
    }
    setProducts(((data ?? []) as unknown as AdminProductRow[]).map(mapAdminProduct))
  }, [client])

  const reloadCoupons = useCallback(async () => {
    const { data, error } = await client
      .from('vestia_coupons')
      .select('code,percent,label,active,created_at')
      .order('code', { ascending: true })
    if (error) {
      setLoadError(`No se pudieron cargar los cupones: ${error.message}`)
      return
    }
    setCoupons(((data ?? []) as unknown as AdminCouponRow[]).map(mapAdminCoupon))
  }, [client])

  const reloadOrders = useCallback(async () => {
    const { data, error } = await client
      .from('vestia_orders')
      .select(ORDER_COLUMNS)
      .order('created_at', { ascending: false })
    if (error) {
      setLoadError(`No se pudieron cargar los pedidos: ${error.message}`)
      return
    }
    setOrders(((data ?? []) as unknown as AdminOrderRow[]).map(mapAdminOrder))
  }, [client])

  const reloadSubscribers = useCallback(async () => {
    const { data, error } = await client
      .from('vestia_newsletter_subscribers')
      .select(SUBSCRIBER_COLUMNS)
      .order('subscribed_at', { ascending: false })
    if (error) {
      setLoadError(`No se pudieron cargar los suscriptores: ${error.message}`)
      return
    }
    setSubscribers(((data ?? []) as unknown as AdminSubscriberRow[]).map(mapAdminSubscriber))
  }, [client])

  const loadAll = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    const [productsResult, couponsResult, ordersResult, subscribersResult, settingsResult] = await Promise.all([
      client
        .from('vestia_products')
        .select(PRODUCT_COLUMNS)
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true }),
      client.from('vestia_coupons').select('code,percent,label,active,created_at').order('code', { ascending: true }),
      client.from('vestia_orders').select(ORDER_COLUMNS).order('created_at', { ascending: false }),
      client
        .from('vestia_newsletter_subscribers')
        .select(SUBSCRIBER_COLUMNS)
        .order('subscribed_at', { ascending: false }),
      client.from('vestia_settings').select('id,free_shipping_from,shipping_cost').eq('id', 'store').maybeSingle(),
    ])

    const errors: string[] = []
    if (productsResult.error) errors.push(`productos: ${productsResult.error.message}`)
    else setProducts(((productsResult.data ?? []) as unknown as AdminProductRow[]).map(mapAdminProduct))

    if (couponsResult.error) errors.push(`cupones: ${couponsResult.error.message}`)
    else setCoupons(((couponsResult.data ?? []) as unknown as AdminCouponRow[]).map(mapAdminCoupon))

    if (ordersResult.error) errors.push(`pedidos: ${ordersResult.error.message}`)
    else setOrders(((ordersResult.data ?? []) as unknown as AdminOrderRow[]).map(mapAdminOrder))

    if (subscribersResult.error) errors.push(`suscriptores: ${subscribersResult.error.message}`)
    else setSubscribers(((subscribersResult.data ?? []) as unknown as AdminSubscriberRow[]).map(mapAdminSubscriber))

    if (settingsResult.error) errors.push(`envíos: ${settingsResult.error.message}`)
    else if (settingsResult.data) onSettingsChange(mapSettingsRow(settingsResult.data as StoreSettingsRow))

    setLoadError(firstErrorMessage(errors))
    setLoading(false)
  }, [client, onSettingsChange])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const pendingOrders = orders.filter((order) => order.status === 'pending').length
  const activeSubscribers = subscribers.filter((subscriber) => subscriber.status === 'subscribed').length

  return (
    <div className="admin-shell" role="dialog" aria-modal="true" aria-label="Panel de administración de Vestia">
      <div className="admin-shell__layout">
        <aside className="admin-side">
          <div className="admin-side__brand">
            <span className="logo">Vestia<span>.</span></span>
            <span className="admin-side__tag">Admin</span>
          </div>

          <div className="admin-side__user">
            <div className="admin-side__avatar" aria-hidden="true">
              {user.name.trim().charAt(0).toUpperCase() || 'A'}
            </div>
            <div>
              <strong>{user.name}</strong>
              <small>{user.email}</small>
              <span className="admin-side__role"><ShieldCheck size={13} /> Administrador/a</span>
            </div>
          </div>

          <nav className="admin-nav" aria-label="Secciones de administración">
            {TABS.map((item) => {
              const Icon = item.icon
              const badge =
                item.id === 'orders' && pendingOrders > 0
                  ? pendingOrders
                  : item.id === 'products'
                    ? products.length
                    : item.id === 'newsletter'
                      ? activeSubscribers
                      : null
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`admin-nav__item${tab === item.id ? ' is-active' : ''}`}
                  aria-current={tab === item.id ? 'page' : undefined}
                  onClick={() => setTab(item.id)}
                >
                  <Icon size={18} />
                  <span>{item.label}</span>
                  {badge !== null && <em>{badge}</em>}
                </button>
              )
            })}
          </nav>

          <div className="admin-side__foot">
            <button type="button" className="admin-btn admin-btn--ghost admin-btn--block" onClick={onClose}>
              <ArrowLeft size={16} /> Volver a la tienda
            </button>
          </div>
        </aside>

        <div className="admin-main">
          <header className="admin-mobilebar">
            <span className="logo">Vestia<span>.</span></span>
            <span className="admin-side__tag">Admin</span>
            <button type="button" className="admin-icon-btn" onClick={onClose} aria-label="Cerrar panel de administración">
              <X size={20} />
            </button>
          </header>

          <main className="admin-content">
            {notice && (
              <div className={`admin-alert admin-alert--${notice.kind}`} role="status">
                {notice.kind === 'error' ? (
                  <AlertTriangle size={16} />
                ) : notice.kind === 'info' ? (
                  <Info size={16} />
                ) : (
                  <Check size={16} />
                )}
                <span>{notice.text}</span>
                <button type="button" className="admin-alert__close" onClick={() => setNotice(null)} aria-label="Cerrar aviso">
                  <X size={15} />
                </button>
              </div>
            )}

            {loadError && (
              <div className="admin-alert admin-alert--error" role="alert">
                <AlertTriangle size={16} />
                <span>{loadError}</span>
              </div>
            )}

            {tab === 'overview' && (
              <AdminOverview
                userName={user.name}
                products={products}
                orders={orders}
                coupons={coupons}
                subscribers={subscribers}
                settings={settings}
                loading={loading}
                onNavigate={setTab}
                onNewProduct={() => {
                  setTab('products')
                  openProductEditor(null)
                }}
                onEditProduct={(product) => {
                  setTab('products')
                  openProductEditor(product)
                }}
              />
            )}

            {tab === 'products' && (
              <AdminProducts
                client={client}
                products={products}
                loading={loading}
                onReload={reloadProducts}
                onCatalogChanged={onCatalogChanged}
                onNotify={notify}
                editRequest={productEditRequest}
                onEditRequestHandled={() => setProductEditRequest(null)}
              />
            )}

            {tab === 'offers' && (
              <AdminOffers
                client={client}
                products={products}
                coupons={coupons}
                subscribers={subscribers}
                loading={loading}
                onReloadProducts={reloadProducts}
                onReloadCoupons={reloadCoupons}
                onCatalogChanged={onCatalogChanged}
                onNotify={notify}
                onEditProduct={(product) => {
                  setTab('products')
                  openProductEditor(product)
                }}
              />
            )}

            {tab === 'orders' && (
              <AdminOrders
                client={client}
                orders={orders}
                loading={loading}
                onReload={reloadOrders}
                onNotify={notify}
              />
            )}

            {tab === 'settings' && (
              <AdminSettings
                client={client}
                settings={settings}
                onSettingsChange={onSettingsChange}
                onCatalogChanged={onCatalogChanged}
                onNotify={notify}
              />
            )}

            {tab === 'newsletter' && (
              <AdminNewsletter
                subscribers={subscribers}
                loading={loading}
                onReload={reloadSubscribers}
                onNotify={notify}
              />
            )}
          </main>
        </div>
      </div>
    </div>
  )
}
