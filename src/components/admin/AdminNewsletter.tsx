import { useMemo, useState } from 'react'
import { Check, Copy, Mail, RefreshCw, Search, Users } from 'lucide-react'
import { formatDateTime, type AdminSubscriber, type NoticeKind } from './types'

type AdminNewsletterProps = {
  subscribers: AdminSubscriber[]
  loading: boolean
  onReload: () => Promise<void> | void
  onNotify: (text: string, kind?: NoticeKind) => void
}

export function AdminNewsletter({ subscribers, loading, onReload, onNotify }: AdminNewsletterProps) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'todos' | 'subscribed' | 'unsubscribed'>('todos')
  const [refreshing, setRefreshing] = useState(false)
  const [copied, setCopied] = useState(false)

  const active = subscribers.filter((subscriber) => subscriber.status === 'subscribed')
  const unsubscribed = subscribers.length - active.length

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return subscribers.filter((subscriber) => {
      if (statusFilter !== 'todos' && subscriber.status !== statusFilter) return false
      if (!query) return true
      return subscriber.email.toLowerCase().includes(query) || subscriber.source.toLowerCase().includes(query)
    })
  }, [subscribers, search, statusFilter])

  const refresh = async () => {
    setRefreshing(true)
    try {
      await onReload()
    } finally {
      setRefreshing(false)
    }
  }

  const copyActiveEmails = async () => {
    if (active.length === 0) return
    try {
      await navigator.clipboard.writeText(active.map((subscriber) => subscriber.email).join(', '))
      setCopied(true)
      onNotify('Correos de suscriptores activos copiados.')
      window.setTimeout(() => setCopied(false), 2400)
    } catch {
      onNotify('No se pudo copiar al portapapeles. Revisa los permisos del navegador.', 'error')
    }
  }

  return (
    <section className="admin-section" aria-labelledby="admin-newsletter-title">
      <div className="admin-section__head">
        <div>
          <span className="admin-eyebrow">Comunidad</span>
          <h1 id="admin-newsletter-title">Suscriptores</h1>
          <p>Revisa quiénes reciben las ofertas por correo. Las campañas se envían desde Ofertas → Campaña por correo.</p>
        </div>
        <button type="button" className="admin-btn admin-btn--ghost" onClick={() => { void refresh() }} disabled={refreshing}>
          <RefreshCw size={16} className={refreshing ? 'admin-spin' : undefined} /> Actualizar
        </button>
      </div>

      <div className="admin-stat-row">
        <div className="admin-mini-stat">
          <Users size={17} />
          <div><strong>{active.length}</strong><span>suscriptores activos</span></div>
        </div>
        <div className="admin-mini-stat">
          <Mail size={17} />
          <div><strong>{subscribers.length}</strong><span>correos registrados en total</span></div>
        </div>
        <div className="admin-mini-stat">
          <span className="admin-badge admin-badge--muted">Baja</span>
          <div><strong>{unsubscribed}</strong><span>dieron de baja el correo</span></div>
        </div>
      </div>

      <div className="admin-callout">
        <Mail size={17} aria-hidden="true" />
        <div>
          <strong>Lista solo de lectura desde la app.</strong>
          <p>
            Por seguridad, las políticas actuales permiten a administradores consultar la lista, pero no editarla ni
            eliminarla desde el navegador. Para enviar una oferta usa la pestaña <strong>Ofertas → Campaña por correo</strong>;
            las bajas se procesan automáticamente desde el enlace de cada correo.
          </p>
        </div>
      </div>

      <div className="admin-toolbar">
        <label className="admin-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por correo o fuente…"
            aria-label="Buscar suscriptores"
          />
        </label>
        <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as 'todos' | 'subscribed' | 'unsubscribed')} aria-label="Filtrar por estado">
          <option value="todos">Todos</option>
          <option value="subscribed">Activos</option>
          <option value="unsubscribed">Dados de baja</option>
        </select>
        <button type="button" className="admin-btn admin-btn--ghost admin-btn--sm" onClick={() => { void copyActiveEmails() }} disabled={active.length === 0}>
          {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? 'Copiados' : 'Copiar correos activos'}
        </button>
        <span className="admin-toolbar__count">{filtered.length} de {subscribers.length}</span>
      </div>

      {loading && subscribers.length === 0 ? (
        <div className="admin-empty">Cargando suscriptores…</div>
      ) : filtered.length === 0 ? (
        <div className="admin-empty">
          <strong>{subscribers.length === 0 ? 'Aún no hay suscriptores.' : 'No hay suscriptores con esos filtros.'}</strong>
          <span>
            {subscribers.length === 0
              ? 'Los correos que se suscriban desde la tienda aparecerán en esta lista.'
              : 'Prueba con otra búsqueda o cambia el filtro de estado.'}
          </span>
        </div>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Correo</th>
                <th>Estado</th>
                <th>Origen</th>
                <th>Suscripción</th>
                <th>Bienvenida</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((subscriber) => (
                <tr key={subscriber.id}>
                  <td data-label="Correo"><strong>{subscriber.email}</strong></td>
                  <td data-label="Estado">
                    <span className={`admin-badge ${subscriber.status === 'subscribed' ? 'admin-badge--ok' : 'admin-badge--muted'}`}>
                      {subscriber.status === 'subscribed' ? 'Activo' : 'Dado de baja'}
                    </span>
                  </td>
                  <td data-label="Origen">{subscriber.source}</td>
                  <td data-label="Suscripción">
                    {formatDateTime(subscriber.subscribedAt)}
                    {subscriber.unsubscribedAt && <small>Baja: {formatDateTime(subscriber.unsubscribedAt)}</small>}
                  </td>
                  <td data-label="Bienvenida">
                    {subscriber.welcomeSentAt ? formatDateTime(subscriber.welcomeSentAt) : <span className="admin-muted">No enviada</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
