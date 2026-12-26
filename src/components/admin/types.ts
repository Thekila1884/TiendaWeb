import type { ArtKey, Category } from '../../data/products'
import { mapProductRow, type ProductRow } from '../../lib/supabase'

export type AdminTab = 'overview' | 'products' | 'offers' | 'orders' | 'settings' | 'newsletter'

export type NoticeKind = 'ok' | 'error' | 'info'

export type Notice = { kind: NoticeKind; text: string }

export type ColorValue = { name: string; hex: string }

export type AdminProduct = {
  id: string
  name: string
  category: Category
  price: number
  oldPrice: number | null
  rating: number
  reviews: number
  art: ArtKey
  tile: string
  description: string
  colors: ColorValue[]
  sizes: string[]
  deal: boolean
  stockLeft: number | null
  collection: 'nueva' | 'esencial' | null
  sortOrder: number
  imageUrl: string
  isActive: boolean
}

export type AdminProductRow = ProductRow & {
  is_active?: boolean | null
  sort_order?: number | string | null
}

export type ProductDraft = {
  id: string
  name: string
  category: Category
  price: string
  oldPrice: string
  deal: boolean
  collection: '' | 'nueva' | 'esencial'
  stockLeft: string
  rating: string
  reviews: string
  description: string
  sizes: string
  colors: ColorValue[]
  art: ArtKey
  tile: string
  imageUrl: string
  isActive: boolean
  sortOrder: string
}

export const EMPTY_PRODUCT_DRAFT: ProductDraft = {
  id: '',
  name: '',
  category: 'Mujer',
  price: '',
  oldPrice: '',
  deal: false,
  collection: 'nueva',
  stockLeft: '',
  rating: '4.8',
  reviews: '0',
  description: '',
  sizes: 'S, M, L',
  colors: [{ name: '', hex: '#f2704a' }],
  art: 'dress',
  tile: '#ffd9c9',
  imageUrl: '',
  isActive: true,
  sortOrder: '0',
}

export const CATEGORY_OPTIONS: Category[] = ['Mujer', 'Calzado', 'Accesorios']

export const ART_OPTIONS: { value: ArtKey; label: string }[] = [
  { value: 'dress', label: 'Vestido' },
  { value: 'blazer', label: 'Blazer' },
  { value: 'shirt', label: 'Camisa' },
  { value: 'cargo', label: 'Pantalón cargo' },
  { value: 'skirt', label: 'Falda' },
  { value: 'hoodie', label: 'Sudadera' },
  { value: 'sneakers', label: 'Zapatillas' },
  { value: 'sandals', label: 'Sandalias' },
  { value: 'bag', label: 'Bolso' },
  { value: 'glasses', label: 'Gafas' },
  { value: 'top', label: 'Top' },
  { value: 'jacket', label: 'Chaqueta' },
]

export const ORDER_STATUS_OPTIONS = [
  { value: 'pending', label: 'Pendiente' },
  { value: 'confirmed', label: 'Confirmado' },
  { value: 'preparing', label: 'En preparación' },
  { value: 'shipped', label: 'Enviado' },
  { value: 'delivered', label: 'Entregado' },
  { value: 'cancelled', label: 'Cancelado' },
] as const

export const PAYMENT_STATUS_OPTIONS = [
  { value: 'pending', label: 'Pago pendiente' },
  { value: 'paid', label: 'Pagado' },
] as const

export const ORDER_STATUS_LABELS: Record<string, string> = Object.fromEntries(
  ORDER_STATUS_OPTIONS.map((item) => [item.value, item.label]),
)

export const PAYMENT_STATUS_LABELS: Record<string, string> = Object.fromEntries(
  PAYMENT_STATUS_OPTIONS.map((item) => [item.value, item.label]),
)

export type AdminCoupon = {
  code: string
  percent: number
  label: string
  active: boolean
  createdAt: string
}

export type AdminCouponRow = {
  code: string
  percent: number | string
  label: string
  active: boolean | null
  created_at: string
}

export type AdminOrderItem = {
  id: number | string
  productId: string | null
  name: string
  variant: string
  size: string
  color: string
  qty: number
  unitPrice: number
  lineTotal: number
}

export type AdminOrder = {
  id: string
  number: string
  status: string
  paymentStatus: string
  customerName: string
  customerEmail: string
  customerPhone: string
  province: string
  district: string
  corregimiento: string
  address: string
  reference: string
  notes: string
  subtotal: number
  discount: number
  couponCode: string | null
  shipping: number
  total: number
  createdAt: string
  confirmationEmailSentAt: string | null
  items: AdminOrderItem[]
}

export type AdminOrderItemRow = {
  id: number | string
  product_id: string | null
  name: string
  variant: string
  size: string
  color: string
  qty: number | string
  unit_price: number | string
  line_total: number | string
}

export type AdminOrderRow = {
  id: string
  number: string
  status: string
  payment_status: string
  customer_name: string
  customer_email: string
  customer_phone: string
  province: string
  district: string
  corregimiento: string | null
  address: string
  reference: string
  notes: string | null
  subtotal: number | string
  discount: number | string
  coupon_code: string | null
  shipping: number | string
  total: number | string
  created_at: string
  confirmation_email_sent_at: string | null
  order_items: AdminOrderItemRow[] | AdminOrderItemRow | null
}

export type AdminSubscriber = {
  id: string
  email: string
  source: string
  status: string
  subscribedAt: string
  unsubscribedAt: string | null
  welcomeSentAt: string | null
}

export type AdminSubscriberRow = {
  id: string
  email: string
  source: string
  status: string
  subscribed_at: string
  unsubscribed_at: string | null
  welcome_email_sent_at: string | null
}

export const round2 = (value: number) => Math.round((value + 1e-9) * 100) / 100

export function mapAdminProduct(row: AdminProductRow): AdminProduct {
  const product = mapProductRow(row)
  return {
    id: product.id,
    name: product.name,
    category: product.category,
    price: product.price,
    oldPrice: product.oldPrice ?? null,
    rating: product.rating,
    reviews: product.reviews,
    art: product.art,
    tile: product.tile,
    description: product.description,
    colors: product.colors,
    sizes: product.sizes,
    deal: Boolean(product.deal),
    stockLeft: product.stockLeft ?? null,
    collection: product.collection ?? null,
    sortOrder: Number(row.sort_order) || 0,
    imageUrl: row.image_url ?? '',
    isActive: row.is_active !== false,
  }
}

export function productToDraft(product: AdminProduct): ProductDraft {
  return {
    id: product.id,
    name: product.name,
    category: product.category,
    price: String(product.price),
    oldPrice: product.oldPrice !== null ? String(product.oldPrice) : '',
    deal: product.deal,
    collection: product.collection ?? '',
    stockLeft: product.stockLeft !== null ? String(product.stockLeft) : '',
    rating: String(product.rating),
    reviews: String(product.reviews),
    description: product.description,
    sizes: product.sizes.join(', '),
    colors: product.colors.length > 0 ? product.colors.map((color) => ({ ...color })) : [{ name: 'Único', hex: '#d9d4cb' }],
    art: product.art,
    tile: product.tile,
    imageUrl: product.imageUrl,
    isActive: product.isActive,
    sortOrder: String(product.sortOrder),
  }
}

export function mapAdminCoupon(row: AdminCouponRow): AdminCoupon {
  return {
    code: row.code,
    percent: Number(row.percent) || 0,
    label: row.label,
    active: row.active !== false,
    createdAt: row.created_at,
  }
}

export function mapAdminOrder(row: AdminOrderRow): AdminOrder {
  const rawItems = Array.isArray(row.order_items) ? row.order_items : row.order_items ? [row.order_items] : []
  return {
    id: row.id,
    number: row.number,
    status: row.status,
    paymentStatus: row.payment_status,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    customerPhone: row.customer_phone,
    province: row.province,
    district: row.district,
    corregimiento: row.corregimiento ?? '',
    address: row.address,
    reference: row.reference,
    notes: row.notes ?? '',
    subtotal: Number(row.subtotal) || 0,
    discount: Number(row.discount) || 0,
    couponCode: row.coupon_code,
    shipping: Number(row.shipping) || 0,
    total: Number(row.total) || 0,
    createdAt: row.created_at,
    confirmationEmailSentAt: row.confirmation_email_sent_at,
    items: rawItems.map((item) => ({
      id: item.id,
      productId: item.product_id,
      name: item.name,
      variant: item.variant,
      size: item.size,
      color: item.color,
      qty: Number(item.qty) || 0,
      unitPrice: Number(item.unit_price) || 0,
      lineTotal: Number(item.line_total) || 0,
    })),
  }
}

export function mapAdminSubscriber(row: AdminSubscriberRow): AdminSubscriber {
  return {
    id: row.id,
    email: row.email,
    source: row.source,
    status: row.status,
    subscribedAt: row.subscribed_at,
    unsubscribedAt: row.unsubscribed_at,
    welcomeSentAt: row.welcome_email_sent_at,
  }
}

export function formatDateTime(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('es-PA', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatDateOnly(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('es-PA', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function slugify(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
}

export function dbError(error: { code?: string; message?: string } | null | undefined) {
  if (!error) return 'No se pudo completar la operación.'
  if (error.code === '23505') return 'Ya existe un registro con ese identificador o correo.'
  if (error.code === '23503') return 'No se puede eliminar porque tiene registros relacionados.'
  if (error.code === '42501' || /permission|policy|row-level/i.test(error.message ?? '')) {
    return 'Tu cuenta no tiene permisos de administrador para esta acción.'
  }
  return error.message || 'No se pudo completar la operación.'
}
