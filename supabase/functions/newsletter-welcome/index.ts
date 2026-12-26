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
  id: string
  email: string
  status: string
  unsubscribe_token: string
  welcome_email_sent_at: string | null
}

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

  let payload: { email?: string }
  try {
    payload = await req.json()
  } catch {
    return json({ error: 'invalid_json' }, 400)
  }

  const email = String(payload.email ?? '').trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return json({ error: 'invalid_email' }, 400)
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } })

  const { data: subscriber, error: lookupError } = await admin
    .from('vestia_newsletter_subscribers')
    .select('id,email,status,unsubscribe_token,welcome_email_sent_at')
    .eq('email', email)
    .maybeSingle<SubscriberRow>()

  if (lookupError) return json({ error: 'subscriber_lookup_failed', message: lookupError.message }, 500)
  if (!subscriber) return json({ ok: false, skipped: 'not_subscribed' }, 200)
  if (subscriber.status !== 'subscribed') return json({ ok: false, skipped: 'unsubscribed' }, 200)
  if (subscriber.welcome_email_sent_at) return json({ ok: true, alreadySent: true })

  const siteUrl = (Deno.env.get('SITE_URL') ?? req.headers.get('origin') ?? 'http://localhost:5199').replace(/\/$/, '')
  const replyTo = Deno.env.get('RESEND_REPLY_TO') ?? undefined
  const unsubscribeUrl = `${siteUrl}/?baja=${subscriber.unsubscribe_token}`

  const { data: settingsRow } = await admin
    .from('vestia_settings')
    .select('free_shipping_from')
    .eq('id', 'store')
    .maybeSingle<{ free_shipping_from: number | string }>()
  const freeShippingFrom = Number(settingsRow?.free_shipping_from)
  const shippingCopy =
    Number.isFinite(freeShippingFrom) && freeShippingFrom > 0
      ? `Envío gratis desde $${(Math.round((freeShippingFrom + 1e-9) * 100) / 100).toFixed(2).replace('.00', '')} en todo Panamá.`
      : 'Envío gratis en todo Panamá.'

  const html = `
  <!doctype html>
  <html lang="es">
    <body style="margin:0;padding:24px;background:#f6f2ea;font-family:Arial,Helvetica,sans-serif;color:#15131a;">
      <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:24px;overflow:hidden;border:1px solid #eee4d6;">
        <div style="padding:30px 32px;background:#ff5a2a;color:#ffffff;">
          <div style="font-size:26px;font-weight:800;letter-spacing:-0.5px;">Vestia<span style="color:#ffe04d;">.</span></div>
          <p style="margin:8px 0 0;font-size:15px;">Ofertas antes que nadie, directo a tu correo.</p>
        </div>
        <div style="padding:28px 32px;">
          <h1 style="margin:0 0 12px;font-size:24px;">¡Bienvenida a Vestia!</h1>
          <p style="margin:0 0 18px;color:#55505f;line-height:1.6;">
            Ya estás en la lista. Recibirás lanzamientos, descuentos y novedades especiales para tu próxima compra.
          </p>

          <div style="margin:22px 0;padding:20px;border-radius:18px;background:#e8ecff;text-align:center;">
            <p style="margin:0 0 6px;font-size:16px;font-weight:700;color:#2b3cff;">${escapeHtml(shippingCopy)}</p>
            <p style="margin:0;font-size:14px;color:#3d4670;">Pago contra entrega: pagas en efectivo cuando recibas tu pedido.</p>
          </div>

          <div style="text-align:center;">
            <a href="${escapeHtml(siteUrl)}" style="display:inline-block;padding:14px 26px;border-radius:999px;background:#15131a;color:#ffffff;font-weight:700;text-decoration:none;font-size:15px;">
              Ver la nueva colección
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
    'Vestia · ¡Bienvenida!',
    '',
    'Ya estás en la lista. Recibirás lanzamientos, descuentos y novedades especiales.',
    '',
    shippingCopy,
    'Pago contra entrega.',
    '',
    `Ver la colección: ${siteUrl}`,
    '',
    `Darme de baja: ${unsubscribeUrl}`,
  ].join('\n')

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [subscriber.email],
      ...(replyTo ? { reply_to: replyTo } : {}),
      subject: 'Bienvenida a Vestia: novedades y ofertas',
      html,
      text,
      headers: {
        'List-Unsubscribe': `<${unsubscribeUrl}>`,
      },
    }),
  })

  const result = (await response.json().catch(() => ({}))) as { id?: string; message?: string }
  if (!response.ok) {
    console.error('Resend error', response.status, result)
    return json({ error: 'email_send_failed', status: response.status, message: result.message }, 502)
  }

  await admin
    .from('vestia_newsletter_subscribers')
    .update({
      welcome_email_sent_at: new Date().toISOString(),
      welcome_email_id: result.id ?? null,
    })
    .eq('id', subscriber.id)
    .is('welcome_email_sent_at', null)

  return json({ ok: true, emailId: result.id ?? null })
})
