import { useMemo, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { AlertTriangle, Check, Loader2, Megaphone, Send } from 'lucide-react'
import type { AdminCoupon, AdminSubscriber, NoticeKind } from './types'

type CampaignPanelProps = {
  client: SupabaseClient
  coupons: AdminCoupon[]
  subscribers: AdminSubscriber[]
  onNotify: (text: string, kind?: NoticeKind) => void
}

type CampaignForm = {
  subject: string
  heading: string
  body: string
  ctaLabel: string
  ctaUrl: string
  coupon: string
}

type CampaignResponse = {
  ok?: boolean
  sent?: number
  failed?: number
  subscribers?: number
  failures?: string[]
  error?: string
}

const FUNCTION_ERROR_LABELS: Record<string, string> = {
  missing_configuration: 'Falta configurar RESEND_API_KEY o RESEND_FROM_EMAIL en las Edge Functions.',
  missing_authorization: 'Tu sesión no llegó a la función. Cierra sesión e inténtalo de nuevo.',
  invalid_session: 'Tu sesión expiró. Vuelve a iniciar sesión.',
  forbidden: 'Tu cuenta no tiene permisos de administrador.',
  invalid_subject: 'El asunto debe tener entre 3 y 140 caracteres.',
  invalid_heading: 'El título debe tener entre 2 y 120 caracteres.',
  invalid_body: 'El cuerpo debe tener entre 5 y 3000 caracteres.',
  invalid_coupon: 'El cupón no es válido.',
  invalid_cta_url: 'La URL del botón debe comenzar con http:// o https://.',
  subscribers_lookup_failed: 'No se pudieron consultar los suscriptores.',
}

const INITIAL_CAMPAIGN: CampaignForm = {
  subject: '',
  heading: '',
  body: '',
  ctaLabel: 'Ver las ofertas',
  ctaUrl: '',
  coupon: '',
}

async function describeFunctionError(error: unknown) {
  const typedError = error as { message?: string; context?: Response }
  const context = typedError?.context
  if (context && typeof context.clone === 'function') {
    try {
      const payload = (await context.clone().json()) as { error?: string; message?: string }
      if (payload?.error) {
        return FUNCTION_ERROR_LABELS[payload.error] ?? payload.message ?? `Error de la función: ${payload.error}`
      }
    } catch {
      /* respuesta no JSON */
    }
  }
  return typedError?.message
    ? `No se pudo enviar la campaña: ${typedError.message}. Verifica que send-offer-campaign esté desplegada y configurada con Resend.`
    : 'No se pudo enviar la campaña. Verifica que send-offer-campaign esté desplegada y configurada con Resend.'
}

export function CampaignPanel({ client, coupons, subscribers, onNotify }: CampaignPanelProps) {
  const [campaign, setCampaign] = useState<CampaignForm>(INITIAL_CAMPAIGN)
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  const activeSubscribers = subscribers.filter((subscriber) => subscriber.status === 'subscribed').length
  const activeCoupons = useMemo(() => coupons.filter((coupon) => coupon.active), [coupons])

  const patchCampaign = (patch: Partial<CampaignForm>) => {
    setCampaign((current) => ({ ...current, ...patch }))
    setError(null)
    setConfirming(false)
    setResult(null)
  }

  const validate = () => {
    const subject = campaign.subject.trim()
    const heading = campaign.heading.trim()
    const body = campaign.body.trim()
    const ctaUrl = campaign.ctaUrl.trim()
    if (subject.length < 3 || subject.length > 140) return 'El asunto debe tener entre 3 y 140 caracteres.'
    if (heading.length < 2 || heading.length > 120) return 'El título debe tener entre 2 y 120 caracteres.'
    if (body.length < 5 || body.length > 3000) return 'El cuerpo debe tener entre 5 y 3000 caracteres.'
    if (ctaUrl && !/^https?:\/\//i.test(ctaUrl)) return 'La URL del botón debe comenzar con http:// o https://.'
    if (activeSubscribers === 0) return 'No hay suscriptores activos para enviar la campaña.'
    return null
  }

  const prepareCampaign = (event: FormEvent) => {
    event.preventDefault()
    if (sending) return
    const validationError = validate()
    if (validationError) {
      setError(validationError)
      setConfirming(false)
      return
    }
    setError(null)
    setResult(null)
    setConfirming(true)
  }

  const sendCampaign = async () => {
    if (sending) return
    const validationError = validate()
    if (validationError) {
      setError(validationError)
      setConfirming(false)
      return
    }
    setSending(true)
    setError(null)
    setResult(null)
    try {
      const payload = {
        subject: campaign.subject.trim(),
        heading: campaign.heading.trim(),
        body: campaign.body.trim(),
        ctaLabel: campaign.ctaLabel.trim() || 'Ver las ofertas',
        ctaUrl: campaign.ctaUrl.trim(),
        ...(campaign.coupon ? { coupon: campaign.coupon } : {}),
      }
      const { data, error: invokeError } = await client.functions.invoke<CampaignResponse>('send-offer-campaign', {
        body: payload,
      })
      if (invokeError) {
        const message = await describeFunctionError(invokeError)
        setError(message)
        setResult({ kind: 'error', text: message })
        setConfirming(false)
        return
      }
      if (!data || data.error) {
        const message = data?.error
          ? FUNCTION_ERROR_LABELS[data.error] ?? `Error de la función: ${data.error}`
          : 'La función no devolvió una respuesta válida.'
        setError(message)
        setResult({ kind: 'error', text: message })
        setConfirming(false)
        return
      }
      const sent = data.sent ?? 0
      const failed = data.failed ?? 0
      const total = data.subscribers ?? activeSubscribers
      if (failed > 0) {
        const text = `Se envió a ${sent} de ${total} suscriptores; ${failed} fallaron. Revisa la configuración de Resend.`
        setResult({ kind: 'error', text })
        setError(text)
      } else if (sent === 0) {
        setResult({ kind: 'ok', text: 'No había suscriptores activos para enviar.' })
        onNotify('Campaña sin envíos: no hay suscriptores activos.', 'info')
      } else {
        const text = `Campaña enviada a ${sent} suscriptor${sent === 1 ? '' : 'es'}.`
        setResult({ kind: 'ok', text })
        onNotify('Campaña enviada.')
        setCampaign((current) => ({ ...current, subject: '', heading: '', body: '', coupon: '' }))
      }
      setConfirming(false)
    } catch (sendError) {
      const message = await describeFunctionError(sendError)
      setError(message)
      setResult({ kind: 'error', text: message })
      setConfirming(false)
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="admin-subsection">
      <div className="admin-callout">
        <Megaphone size={17} aria-hidden="true" />
        <div>
          <strong>Envía una oferta a tus suscriptores.</strong>
          <p>
            Se enviará con la Edge Function <code>send-offer-campaign</code> y Resend a los{' '}
            <strong>{activeSubscribers}</strong> suscriptores activos, con su enlace de baja personalizado.
          </p>
        </div>
      </div>

      <form className="admin-form admin-campaign-form" onSubmit={prepareCampaign} noValidate>
        <div className="admin-form-grid admin-form-grid--2">
          <label className="admin-field">
            <span>Asunto del correo</span>
            <input
              value={campaign.subject}
              onChange={(event) => patchCampaign({ subject: event.target.value })}
              placeholder="Ofertas de la semana en Vestia"
              maxLength={140}
            />
          </label>
          <label className="admin-field">
            <span>Título dentro del correo</span>
            <input
              value={campaign.heading}
              onChange={(event) => patchCampaign({ heading: event.target.value })}
              placeholder="Hasta 40% en tu look"
              maxLength={120}
            />
          </label>
          <label className="admin-field admin-field--wide">
            <span>Mensaje</span>
            <textarea
              rows={5}
              value={campaign.body}
              onChange={(event) => patchCampaign({ body: event.target.value })}
              placeholder="Aprovecha los descuentos antes de que termine el día."
              maxLength={3000}
            />
            <small className="admin-field__hint admin-field__hint--right">{campaign.body.length}/3000</small>
          </label>
          <label className="admin-field">
            <span>Texto del botón</span>
            <input
              value={campaign.ctaLabel}
              onChange={(event) => patchCampaign({ ctaLabel: event.target.value })}
              placeholder="Ver las ofertas"
              maxLength={60}
            />
          </label>
          <label className="admin-field">
            <span>URL del botón (opcional)</span>
            <input
              type="url"
              value={campaign.ctaUrl}
              onChange={(event) => patchCampaign({ ctaUrl: event.target.value })}
              placeholder="https://vestia.vendedores.site"
            />
          </label>
          <label className="admin-field">
            <span>Cupón (opcional)</span>
            <select
              value={campaign.coupon}
              onChange={(event) => patchCampaign({ coupon: event.target.value })}
            >
              <option value="">Sin cupón</option>
              {activeCoupons.map((coupon) => (
                <option key={coupon.code} value={coupon.code}>
                  {coupon.code} · {coupon.percent}% · {coupon.label}
                </option>
              ))}
            </select>
            <small className="admin-field__hint">
              Los cupones siguen desactivados en la tienda; si incluyes uno, el cliente verá el código pero aún no podrá aplicarlo en la web.
            </small>
          </label>
        </div>

        {error && <p className="admin-alert admin-alert--error" role="alert">{error}</p>}
        {result && (
          <p className={`admin-alert admin-alert--${result.kind}`} role="status">
            {result.kind === 'ok' ? <Check size={16} /> : <AlertTriangle size={16} />}
            {result.text}
          </p>
        )}

        {confirming ? (
          <div className="admin-campaign-confirm">
            <p>
              Se enviará <strong>«{campaign.subject.trim()}»</strong> a <strong>{activeSubscribers}</strong>{' '}
              suscriptor{activeSubscribers === 1 ? '' : 'es'} activo{activeSubscribers === 1 ? '' : 's'}. ¿Confirmas el envío?
            </p>
            <div className="admin-campaign-confirm__actions">
              <button type="button" className="admin-btn admin-btn--ghost" onClick={() => setConfirming(false)} disabled={sending}>
                Cancelar
              </button>
              <button type="button" className="admin-btn admin-btn--primary" onClick={() => { void sendCampaign() }} disabled={sending}>
                {sending ? <Loader2 size={16} className="admin-spin" /> : <Send size={16} />}
                {sending ? 'Enviando…' : 'Confirmar envío'}
              </button>
            </div>
          </div>
        ) : (
          <div className="admin-form__actions">
            <button type="submit" className="admin-btn admin-btn--primary" disabled={sending || activeSubscribers === 0}>
              <Send size={16} /> Revisar y enviar campaña
            </button>
            {activeSubscribers === 0 && <span className="admin-field__hint">No hay suscriptores activos.</span>}
          </div>
        )}
      </form>
    </div>
  )
}
