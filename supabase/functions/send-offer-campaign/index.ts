import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })

const escapeHtml = (value: unknown) =>
  String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char)

type SubscriberRow = {
  email: string
  unsubscribe_token: string
}

type CampaignPayload = {
  subject?: string
  heading?: string
  body?: string
  coupon?: string
  ctaLabel?: string
  ctaUrl?: string
}

const PAGE_SIZE = 100
const BATCH_SIZE = 50

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const resendKey = Deno.env.get('RESEND_API_KEY')
  const fromEmail = Deno.env.get('RESEND_FROM_EMAIL')

  if (!supabaseUrl || !serviceRoleKey || !resendKey || !fromEmail) {
    return json({ error: 'missing_configuration' }, 500)
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } })

  // Solo administradores: se valida el JWT del usuario que invoca la función.
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim()
  if (!token) return json({ error: 'missing_authorization' }, 401)

  const { data: userData, error: userError } = await admin.auth.getUser(token)
  if (userError || !userData.user) return json({ error: 'invalid_session' }, 401)

  let isAdmin = userData.user.app_metadata?.role === 'admin'
  if (!isAdmin) {
    const { data: adminRow } = await admin
      .from('vestia_admin_users')
      .select('user_id')
      .eq('user_id', userData.user.id)
      .maybeSingle()
    isAdmin = Boolean(adminRow)
  }
  if (!isAdmin) return json({ error: 'forbidden' }, 403)

  let payload: CampaignPayload
  try {
    payload = await req.json()
  } catch {
    return json({ error: 'invalid_json' }, 400)
  }

  const subject = String(payload.subject ?? '').trim()
  const heading = String(payload.heading ?? '').trim()
  const body = String(payload.body ?? '').trim()
  const coupon = String(payload.coupon ?? '').trim().toUpperCase()
  const ctaLabel = String(payload.ctaLabel ?? '').trim()
  const ctaUrl = String(payload.ctaUrl ?? '').trim()

  if (subject.length < 3 || subject.length > 140) return json({ error: 'invalid_subject' }, 400)
  if (heading.length < 2 || heading.length > 120) return json({ error: 'invalid_heading' }, 400)
  if (body.length < 5 || body.length > 3000) return json({ error: 'invalid_body' }, 400)
  if (coupon && !/^[A-Z0-9_-]{2,32}$/.test(coupon)) return json({ error: 'invalid_coupon' }, 400)
  if (ctaUrl && !/^https?:\/\//i.test(ctaUrl)) return json({ error: 'invalid_cta_url' }, 400)

  const siteUrl = (Deno.env.get('SITE_URL') ?? req.headers.get('origin') ?? 'http://localhost:5199').replace(/\/$/, '')
  const replyTo = Deno.env.get('RESEND_REPLY_TO') ?? undefined
  const safeCtaUrl = ctaUrl || siteUrl
  const safeCtaLabel = ctaLabel || 'Ver las ofertas'
  const bodyHtml = escapeHtml(body).replace(/\n/g, '<br>')

  const subscribers: SubscriberRow[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await admin
      .from('vestia_newsletter_subscribers')
      .select('email,unsubscribe_token')
      .eq('status', 'subscribed')
      .order('subscribed_at', { ascending: true })
      .range(from, from + PAGE_SIZE - 1)
      .returns<SubscriberRow[]>()
    if (error) return json({ error: 'subscribers_lookup_failed', message: error.message }, 500)
    const page = data ?? []
    subscribers.push(...page)
    if (page.length < PAGE_SIZE) break
  }

  if (subscribers.length === 0) return json({ ok: true, sent: 0, failed: 0, subscribers: 0 })

  const buildEmail = (subscriber: SubscriberRow) => {
    const unsubscribeUrl = `${siteUrl}/?baja=${subscriber.unsubscribe_token}`
    const html = `
    <!doctype html>
    <html lang="es">
      <body style="margin:0;padding:24px;background:#f6f2ea;font-family:Arial,Helvetica,sans-serif;color:#15131a;">
        <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:24px;overflow:hidden;border:1px solid #eee4d6;">
          <div style="padding:28px 32px;background:#2b3cff;color:#ffffff;">
            <div style="font-size:26px;font-weight:800;letter-spacing:-0.5px;">Vestia<span style="color:#ffe04d;">.</span></div>
          </div>
          <div style="padding:28px 32px;">
            <h1 style="margin:0 0 14px;font-size:24px;line-height:1.25;">${escapeHtml(heading)}</h1>
            <p style="margin:0 0 20px;color:#55505f;line-height:1.65;font-size:15px;">${bodyHtml}</p>
            ${
              coupon
                ? `<div style="margin:20px 0;padding:18px;border-radius:16px;background:#fff6d6;text-align:center;">
                    <p style="margin:0 0 4px;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:0.6px;color:#6b5a13;">Cupón</p>
                    <p style="margin:0;font-size:26px;font-weight:800;letter-spacing:1px;color:#15131a;">${escapeHtml(coupon)}</p>
                  </div>`
                : ''
            }
            <div style="text-align:center;margin:24px 0 8px;">
              <a href="${escapeHtml(safeCtaUrl)}" style="display:inline-block;padding:14px 26px;border-radius:999px;background:#ff5a2a;color:#ffffff;font-weight:700;text-decoration:none;font-size:15px;">
                ${escapeHtml(safeCtaLabel)}
              </a>
            </div>
          </div>
          <div style="padding:18px 32px;background:#15131a;color:#cfc8d8;font-size:12px;line-height:1.65;">
            Recibes este correo porque te suscribiste a las ofertas de Vestia.<br>
            <a href="${escapeHtml(unsubscribeUrl)}" style="color:#ffe04d;">Darme de baja de las ofertas</a>
          </div>
        </div>
      </body>
    </html>`

    const text = [
      `Vestia · ${heading}`,
      '',
      body,
      ...(coupon ? ['', `Cupón: ${coupon}`] : []),
      '',
      `${safeCtaLabel}: ${safeCtaUrl}`,
      '',
      `Darme de baja: ${unsubscribeUrl}`,
    ].join('\n')

    return {
      from: fromEmail,
      to: [subscriber.email],
      ...(replyTo ? { reply_to: replyTo } : {}),
      subject,
      html,
      text,
      headers: {
        'List-Unsubscribe': `<${unsubscribeUrl}>`,
      },
    }
  }

  let sent = 0
  let failed = 0
  const failures: string[] = []

  for (let index = 0; index < subscribers.length; index += BATCH_SIZE) {
    const chunk = subscribers.slice(index, index + BATCH_SIZE)
    const response = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(chunk.map(buildEmail)),
    })

    if (!response.ok) {
      const result = (await response.json().catch(() => ({}))) as { message?: string }
      failed += chunk.length
      failures.push(result.message ?? `HTTP ${response.status}`)
      continue
    }
    sent += chunk.length
  }

  return json({ ok: failed === 0, sent, failed, subscribers: subscribers.length, failures })
})
