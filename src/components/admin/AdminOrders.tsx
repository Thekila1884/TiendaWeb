import { useMemo, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  Banknote,
  ClipboardList,
  Loader2,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  Save,
  Search,
  X,
} from 'lucide-react'
import { formatPrice } from '../../data/products'
import {
  ORDER_STATUS_LABELS,
  ORDER_STATUS_OPTIONS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_OPTIONS,
  dbError,
  formatDateTime,
  round2,
  type AdminOrder,
  type NoticeKind,
} from './types'

type AdminOrdersProps = {
  client: SupabaseClient
  orders: AdminOrder[]
  loading: boolean
  onReload: () => Promise<void> | void
  onNotify: (text: string, kind?: NoticeKind) => void
}

type ConfirmationResult = {
  ok?: boolean
  alreadySent?: boolean
  error?: string
  message?: string
}

const CONFIRMATION_ERRORS: Record<string, string> = {
  missing_configuration: 'Falta configurar RESEND_API_KEY o RESEND_FROM_EMAIL en la Edge Function.',
  missing_order_id: 'No se recibió el pedido para enviar el correo.',
  order_not_found: 'El pedido ya no existe.',
  email_send_failed: 'Resend rechazó el envío. Revisa la configuración de correo.',
  invalid_json: 'La función no entendió la solicitud.',
}

async function describeFunctionError(error: unknown) {
  const typedError = error as { message?: string; context?: Response }
  const context = typedError?.context
  if (context && typeof context.clone === 'function') {
    try {
      const payload = (await context.clone().json()) as ConfirmationResult
      if (payload?.error) {
        return CONFIRMATION_ERRORS[payload.error] ?? payload.message ?? `Error de la función: ${payload.error}`
      }
    } catch {
      /* respuesta sin JSON */
    }
  }
  return typedError?.message
    ? `No se pudo enviar el correo: ${typedError.message}. Verifica que send-order-confirmation esté desplegada.`
    : 'No se pudo enviar el correo. Verifica que send-order-confirmation esté desplegada.'
}

function statusClass(status: string) {
  return `admin-badge admin-badge--status admin-badge--status-${status}`
}

export function AdminOrders({ client, orders, loading, onReload, onNotify }: AdminOrdersProps) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('todos')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [statusDraft, setStatusDraft] = useState('pending')
  const [paymentDraft, setPaymentDraft] = useState('pending')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [sendingEmail, setSendingEmail] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  const selectedOrder = useMemo(
    () => orders.find((order) => order.id === selectedId) ?? null,
    [orders, selectedId],
  )

  const filteredOrders = useMemo(() => {
    const query = search.trim().toLowerCase()
    return orders.filter((order) => {
      if (statusFilter !== 'todos' && order.status !== statusFilter) return false
      if (!query) return true
      const haystack = [
        order.number,
        order.customerName,
        order.customerEmail,
        order.customerPhone,
        order.province,
        order.district,
        order.corregimiento,
        order.address,
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(query)
    })
  }, [orders, search, statusFilter])

  const counts = useMemo(() => {
    const byStatus: Record<string, number> = { todos: orders.length }
    for (const order of orders) byStatus[order.status] = (byStatus[order.status] ?? 0) + 1
    return byStatus
  }, [orders])

  const openOrder = (order: AdminOrder) => {
    setSelectedId(order.id)
    setStatusDraft(order.status)
    setPaymentDraft(order.paymentStatus)
    setSaveError(null)
  }

  const closeOrder = () => {
    if (saving || sendingEmail) return
    setSelectedId(null)
    setSaveError(null)
  }

  const refreshOrders = async () => {
    setRefreshing(true)
    try {
      await onReload()
    } finally {
      setRefreshing(false)
    }
  }

  const saveOrder = async () => {
    if (!selectedOrder || saving) return
    setSaving(true)
    setSaveError(null)
    try {
      const { error } = await client
        .from('vestia_orders')
        .update({ status: statusDraft, payment_status: paymentDraft })
        .eq('id', selectedOrder.id)
        .select('id')
        .single()
      if (error) {
        setSaveError(dbError(error))
        return
      }
      await onReload()
      const statusLabel = ORDER_STATUS_LABELS[statusDraft] ?? statusDraft
      onNotify(`Pedido ${selectedOrder.number} actualizado a «${statusLabel}».`)
    } catch (saveCaught) {
      setSaveError(saveCaught instanceof Error ? saveCaught.message : 'No se pudo actualizar el pedido.')
    } finally {
      setSaving(false)
    }
  }

  const sendConfirmation = async () => {
    if (!selectedOrder || sendingEmail) return
    setSendingEmail(true)
    setSaveError(null)
    try {
      const { data, error } = await client.functions.invoke<ConfirmationResult>('send-order-confirmation', {
        body: { orderId: selectedOrder.id },
      })
      if (error) {
        setSaveError(await describeFunctionError(error))
        return
      }
      if (!data || data.error) {
        setSaveError(
          data?.error
            ? CONFIRMATION_ERRORS[data.error] ?? `Error de la función: ${data.error}`
            : 'La función no devolvió una respuesta válida.',
        )
        return
      }
      await onReload()
      onNotify(
        data.alreadySent
          ? 'El correo de confirmación ya se había enviado antes.'
          : `Correo de confirmación enviado a ${selectedOrder.customerEmail}.`,
      )
    } catch (sendError) {
      setSaveError(await describeFunctionError(sendError))
    } finally {
      setSendingEmail(false)
    }
  }

  return (
    <section className="admin-section" aria-labelledby="admin-orders-title">
      <div className="admin-section__head">
        <div>
          <span className="admin-eyebrow">Ventas</span>
          <h1 id="admin-orders-title">Pedidos</h1>
          <p>Consulta los pedidos contra entrega, revisa la dirección de entrega y actualiza su estado.</p>
        </div>
        <button type="button" className="admin-btn admin-btn--ghost" onClick={() => { void refreshOrders() }} disabled={refreshing}>
          <RefreshCw size={16} className={refreshing ? 'admin-spin' : undefined} /> Actualizar
        </button>
      </div>

      <div className="admin-pills" role="group" aria-label="Filtrar pedidos por estado">
        <button
          type="button"
          className={`admin-pill${statusFilter === 'todos' ? ' is-active' : ''}`}
          onClick={() => setStatusFilter('todos')}
        >
          Todos <span>{counts.todos ?? 0}</span>
        </button>
        {ORDER_STATUS_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            className={`admin-pill${statusFilter === option.value ? ' is-active' : ''}`}
            onClick={() => setStatusFilter(option.value)}
          >
            {option.label} <span>{counts[option.value] ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="admin-toolbar">
        <label className="admin-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por número, cliente, correo, teléfono o dirección…"
            aria-label="Buscar pedidos"
          />
        </label>
        <span className="admin-toolbar__count">{filteredOrders.length} de {orders.length} pedidos</span>
      </div>

      {loading && orders.length === 0 ? (
        <div className="admin-empty">Cargando pedidos…</div>
      ) : filteredOrders.length === 0 ? (
        <div className="admin-empty">
          <strong>{orders.length === 0 ? 'Aún no hay pedidos.' : 'No hay pedidos con esos filtros.'}</strong>
          <span>
            {orders.length === 0
              ? 'Cuando un cliente confirme su pedido contra entrega aparecerá aquí.'
              : 'Prueba con otro estado o limpia la búsqueda.'}
          </span>
        </div>
      ) : (
        <div className="admin-orders">
          {filteredOrders.map((order) => (
            <button
              type="button"
              key={order.id}
              className="admin-order-row"
              onClick={() => openOrder(order)}
              aria-label={`Ver pedido ${order.number} de ${order.customerName}`}
            >
              <span className="admin-order-row__main">
                <strong>{order.number}</strong>
                <small>{formatDateTime(order.createdAt)}</small>
              </span>
              <span className="admin-order-row__customer">
                <strong>{order.customerName}</strong>
                <small>{order.customerEmail}</small>
              </span>
              <span className="admin-order-row__items">
                {order.items.length} artículo{order.items.length === 1 ? '' : 's'}
              </span>
              <span className="admin-order-row__total">{formatPrice(order.total)}</span>
              <span className="admin-badges">
                <span className={statusClass(order.status)}>{ORDER_STATUS_LABELS[order.status] ?? order.status}</span>
                <span className={`admin-badge ${order.paymentStatus === 'paid' ? 'admin-badge--ok' : 'admin-badge--warn'}`}>
                  {PAYMENT_STATUS_LABELS[order.paymentStatus] ?? order.paymentStatus}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}

      {selectedOrder && (
        <div
          className="admin-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeOrder()
          }}
        >
          <div className="admin-modal admin-order-modal" role="dialog" aria-modal="true" aria-labelledby="admin-order-title">
            <header className="admin-modal__head">
              <div>
                <span className="admin-modal__eyebrow">Pedido</span>
                <h2 id="admin-order-title">{selectedOrder.number}</h2>
              </div>
              <button type="button" className="admin-modal__close" onClick={closeOrder} disabled={saving || sendingEmail} aria-label="Cerrar">
                <X size={19} />
              </button>
            </header>

            <div className="admin-order-detail">
              <div className="admin-order-detail__top">
                <span className={statusClass(selectedOrder.status)}>
                  {ORDER_STATUS_LABELS[selectedOrder.status] ?? selectedOrder.status}
                </span>
                <span className="admin-order-detail__date">Creado el {formatDateTime(selectedOrder.createdAt)}</span>
              </div>

              <div className="admin-order-detail__grid">
                <section className="admin-detail-card">
                  <h3>Cliente</h3>
                  <p><strong>{selectedOrder.customerName}</strong></p>
                  <p><a href={`mailto:${selectedOrder.customerEmail}`}><Mail size={14} /> {selectedOrder.customerEmail}</a></p>
                  <p><a href={`tel:${selectedOrder.customerPhone}`}><Phone size={14} /> {selectedOrder.customerPhone}</a></p>
                </section>

                <section className="admin-detail-card">
                  <h3><MapPin size={15} /> Entrega</h3>
                  <p>{selectedOrder.address}</p>
                  {selectedOrder.corregimiento && <p>{selectedOrder.corregimiento}</p>}
                  <p>{selectedOrder.district}, {selectedOrder.province}</p>
                  <p><strong>Referencia:</strong> {selectedOrder.reference}</p>
                  {selectedOrder.notes && <p><strong>Indicaciones:</strong> {selectedOrder.notes}</p>}
                </section>
              </div>

              <section className="admin-detail-card">
                <h3><ClipboardList size={15} /> Artículos</h3>
                <ul className="admin-order-items">
                  {selectedOrder.items.map((item) => (
                    <li key={item.id}>
                      <span>
                        <strong>{item.qty}× {item.name}</strong>
                        <small>{item.variant} · {formatPrice(item.unitPrice)} c/u</small>
                      </span>
                      <strong>{formatPrice(round2(item.lineTotal))}</strong>
                    </li>
                  ))}
                </ul>
                <dl className="admin-order-totals">
                  <div><dt>Subtotal</dt><dd>{formatPrice(selectedOrder.subtotal)}</dd></div>
                  {selectedOrder.discount > 0 && (
                    <div><dt>Descuento{selectedOrder.couponCode ? ` (${selectedOrder.couponCode})` : ''}</dt><dd>-{formatPrice(selectedOrder.discount)}</dd></div>
                  )}
                  <div><dt>Envío</dt><dd>{selectedOrder.shipping === 0 ? 'Gratis' : formatPrice(selectedOrder.shipping)}</dd></div>
                  <div className="admin-order-totals__total"><dt>Total contra entrega</dt><dd>{formatPrice(selectedOrder.total)}</dd></div>
                </dl>
              </section>

              <section className="admin-detail-card admin-order-update">
                <h3><Banknote size={15} /> Seguimiento del pedido</h3>
                <div className="admin-form-grid admin-form-grid--2">
                  <label className="admin-field">
                    <span>Estado del pedido</span>
                    <select value={statusDraft} onChange={(event) => { setStatusDraft(event.target.value); setSaveError(null) }}>
                      {ORDER_STATUS_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="admin-field">
                    <span>Estado del pago</span>
                    <select value={paymentDraft} onChange={(event) => { setPaymentDraft(event.target.value); setSaveError(null) }}>
                      {PAYMENT_STATUS_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <p className="admin-field__hint">
                  Pago contra entrega: marca el pago como «Pagado» cuando el cliente reciba y pague su pedido.
                </p>
                <div className="admin-order-email">
                  <span>
                    Correo de confirmación:{' '}
                    <strong>{selectedOrder.confirmationEmailSentAt ? `enviado el ${formatDateTime(selectedOrder.confirmationEmailSentAt)}` : 'aún no enviado'}</strong>
                  </span>
                  {!selectedOrder.confirmationEmailSentAt && (
                    <button
                      type="button"
                      className="admin-btn admin-btn--ghost admin-btn--sm"
                      onClick={() => { void sendConfirmation() }}
                      disabled={sendingEmail || saving}
                    >
                      {sendingEmail ? <Loader2 size={15} className="admin-spin" /> : <Mail size={15} />}
                      {sendingEmail ? 'Enviando…' : 'Enviar correo de confirmación'}
                    </button>
                  )}
                </div>
              </section>

              {saveError && <p className="admin-alert admin-alert--error" role="alert">{saveError}</p>}
            </div>

            <footer className="admin-modal__foot">
              <button type="button" className="admin-btn admin-btn--ghost" onClick={closeOrder} disabled={saving || sendingEmail}>
                Cerrar
              </button>
              <button
                type="button"
                className="admin-btn admin-btn--primary"
                onClick={() => { void saveOrder() }}
                disabled={saving || sendingEmail || (statusDraft === selectedOrder.status && paymentDraft === selectedOrder.paymentStatus)}
              >
                {saving ? <Loader2 size={16} className="admin-spin" /> : <Save size={16} />}
                {saving ? 'Guardando…' : 'Guardar cambios'}
              </button>
            </footer>
          </div>
        </div>
      )}
    </section>
  )
}
