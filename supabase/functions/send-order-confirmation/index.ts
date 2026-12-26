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

const money = (value: unknown) => `$${(Math.round((Number(value) + 1e-9) * 100) / 100).toFixed(2)}`

type OrderRow = {
  id: string
  number: string
  customer_name: string
  customer_email: string
  customer_phone: string
  province: string
  district: string
  corregimiento: string | null
  address: string
  reference: string
  notes: string | null
  subtotal: number
  discount: number
  coupon_code: string | null
  shipping: number
  total: number
  payment_method: string
  confirmation_email_sent_at: string | null
  created_at: string
}

type OrderItemRow = {
  name: string
  variant: string
  qty: number
  line_total: number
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

  let payload: { orderId?: string; record?: { id?: string } }
  try {
    payload = await req.json()
  } catch {
    return json({ error: 'invalid_json' }, 400)
  }

  const orderId = payload.orderId ?? payload.record?.id
  if (!orderId) return json({ error: 'missing_order_id' }, 400)

  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } })

  const { data: order, error: orderError } = await admin
    .from('vestia_orders')
    .select(
      'id,number,customer_name,customer_email,customer_phone,province,district,corregimiento,address,reference,notes,subtotal,discount,coupon_code,shipping,total,payment_method,confirmation_email_sent_at,created_at',
    )
    .eq('id', orderId)
    .maybeSingle<OrderRow>()

  if (orderError) return json({ error: 'order_lookup_failed', message: orderError.message }, 500)
  if (!order) return json({ error: 'order_not_found' }, 404)
  if (order.confirmation_email_sent_at) return json({ ok: true, alreadySent: true })

  const { data: items, error: itemsError } = await admin
    .from('vestia_order_items')
    .select('name,variant,qty,line_total')
    .eq('order_id', order.id)
    .returns<OrderItemRow[]>()

  if (itemsError) return json({ error: 'items_lookup_failed', message: itemsError.message }, 500)

  const siteUrl = (Deno.env.get('SITE_URL') ?? req.headers.get('origin') ?? 'http://localhost:5199').replace(/\/$/, '')
  const replyTo = Deno.env.get('RESEND_REPLY_TO') ?? undefined

  const itemsHtml = (items ?? [])
    .map(
      (item) => `
        <tr>
          <td style="padding:10px 0;border-bottom:1px solid #eee4d6;">
            <strong>${escapeHtml(item.name)}</strong><br>
            <span style="color:#6f6a78;font-size:13px;">${escapeHtml(item.variant)}</span>
          </td>
          <td style="padding:10px 0;border-bottom:1px solid #eee4d6;text-align:center;">${escapeHtml(item.qty)}×</td>
          <td style="padding:10px 0;border-bottom:1px solid #eee4d6;text-align:right;font-weight:700;">${money(item.line_total)}</td>
        </tr>`,
    )
    .join('')

  const itemsText = (items ?? [])
    .map((item) => `- ${item.qty}× ${item.name} (${item.variant}): ${money(item.line_total)}`)
    .join('\n')

  const addressLine = [
    order.address,
    order.corregimiento,
    `${order.district}, ${order.province}`,
  ]
    .filter((part) => Boolean(part && part.trim()))
    .map(escapeHtml)
    .join(', ')

  const html = `
  <!doctype html>
  <html lang="es">
    <body style="margin:0;padding:24px;background:#f6f2ea;font-family:Arial,Helvetica,sans-serif;color:#15131a;">
      <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:24px;overflow:hidden;border:1px solid #eee4d6;">
        <div style="padding:28px 32px;background:#2b3cff;color:#ffffff;">
          <div style="font-size:26px;font-weight:800;letter-spacing:-0.5px;">Vestia<span style="color:#ffe04d;">.</span></div>
          <p style="margin:8px 0 0;font-size:15px;opacity:0.9;">¡Gracias por tu compra, ${escapeHtml(order.customer_name.split(' ')[0])}!</p>
        </div>
        <div style="padding:28px 32px;">
          <h1 style="margin:0 0 8px;font-size:22px;">Tu pedido está confirmado</h1>
          <p style="margin:0 0 20px;color:#55505f;line-height:1.55;">
            Guarda tu número de pedido: <strong>${escapeHtml(order.number)}</strong>.
            Te contactaremos al <strong>${escapeHtml(order.customer_phone)}</strong> para coordinar la entrega.
          </p>

          <table style="width:100%;border-collapse:collapse;font-size:14px;">
            <tbody>${itemsHtml}</tbody>
          </table>

          <table style="width:100%;border-collapse:collapse;font-size:14px;margin-top:16px;">
            <tr><td style="padding:4px 0;">Subtotal</td><td style="padding:4px 0;text-align:right;">${money(order.subtotal)}</td></tr>
            ${
              Number(order.discount) > 0
                ? `<tr><td style="padding:4px 0;">Descuento${order.coupon_code ? ` (${escapeHtml(order.coupon_code)})` : ''}</td><td style="padding:4px 0;text-align:right;">-${money(order.discount)}</td></tr>`
                : ''
            }
            <tr><td style="padding:4px 0;">Envío</td><td style="padding:4px 0;text-align:right;">${Number(order.shipping) === 0 ? 'Gratis' : money(order.shipping)}</td></tr>
            <tr>
              <td style="padding:12px 0 0;font-weight:700;font-size:15px;">Total contra entrega</td>
              <td style="padding:12px 0 0;text-align:right;font-weight:800;font-size:17px;">${money(order.total)}</td>
            </tr>
          </table>

          <div style="margin-top:24px;padding:18px;border-radius:16px;background:#f6f2ea;">
            <p style="margin:0 0 6px;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:0.6px;color:#55505f;">Dirección de entrega</p>
            <p style="margin:0;line-height:1.55;font-size:14px;">
              <strong>${escapeHtml(order.customer_name)}</strong><br>
              ${addressLine}<br>
              Referencia: ${escapeHtml(order.reference)}${order.notes ? `<br>Indicaciones: ${escapeHtml(order.notes)}` : ''}
            </p>
          </div>

          <div style="margin-top:20px;padding:16px 18px;border-radius:16px;background:#e8ecff;">
            <p style="margin:0;line-height:1.55;font-size:14px;">
              <strong>Pago contra entrega:</strong> ten listo ${money(order.total)} en efectivo.
              Pagas al repartidor cuando recibas tu pedido. Entrega estimada: 2 a 4 días hábiles.
            </p>
          </div>

          <p style="margin:24px 0 0;font-size:13px;color:#6f6a78;line-height:1.55;">
            ¿Dudas con tu pedido? Responde a este correo indicando tu número <strong>${escapeHtml(order.number)}</strong>.
          </p>
        </div>
        <div style="padding:18px 32px;background:#15131a;color:#cfc8d8;font-size:12px;line-height:1.65;">
          <a href="${escapeHtml(siteUrl)}" style="color:#ffe04d;font-weight:700;text-decoration:none;">Visitar Vestia</a> ·
          Moda para todos los días en Panamá.
        </div>
      </div>
    </body>
  </html>`

  const text = [
    `Vestia · Pedido ${order.number} confirmado`,
    '',
    `Hola ${order.customer_name.split(' ')[0]}, recibimos tu pedido.`,
    '',
    itemsText,
    '',
    `Subtotal: ${money(order.subtotal)}`,
    Number(order.discount) > 0 ? `Descuento${order.coupon_code ? ` (${order.coupon_code})` : ''}: -${money(order.discount)}` : '',
    `Envío: ${Number(order.shipping) === 0 ? 'Gratis' : money(order.shipping)}`,
    `Total contra entrega: ${money(order.total)}`,
    '',
    'Dirección de entrega:',
    `${order.customer_name}`,
    `${order.address}${order.corregimiento ? `, ${order.corregimiento}` : ''}`,
    `${order.district}, ${order.province}`,
    `Referencia: ${order.reference}`,
    order.notes ? `Indicaciones: ${order.notes}` : '',
    `Teléfono: ${order.customer_phone}`,
    '',
    `Pago contra entrega en efectivo al recibir. Te contactaremos al ${order.customer_phone} para coordinar la entrega (2 a 4 días hábiles).`,
    '',
    siteUrl,
  ]
    .filter((line, index, lines) => line !== '' || lines[index - 1] !== '')
    .join('\n')

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [order.customer_email],
      ...(replyTo ? { reply_to: replyTo } : {}),
      subject: `Tu pedido ${order.number} está confirmado · Vestia`,
      html,
      text,
    }),
  })

  const result = (await response.json().catch(() => ({}))) as { id?: string; message?: string }
  if (!response.ok) {
    console.error('Resend error', response.status, result)
    return json({ error: 'email_send_failed', status: response.status, message: result.message }, 502)
  }

  await admin
    .from('vestia_orders')
    .update({
      confirmation_email_sent_at: new Date().toISOString(),
      confirmation_email_id: result.id ?? null,
    })
    .eq('id', order.id)
    .is('confirmation_email_sent_at', null)

  return json({ ok: true, emailId: result.id ?? null })
})
