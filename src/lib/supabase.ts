import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import {
  FREE_SHIPPING_FROM,
  SHIPPING_COST,
  type ArtKey,
  type Category,
  type Product,
} from '../data/products'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? ''

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey)

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null

export type AuthUser = {
  id: string
  email: string
  name: string
  avatarUrl: string | null
}

export type ProductRow = {
  id: string
  name: string
  category: string
  price: number | string
  old_price: number | string | null
  rating: number | string
  reviews: number | string
  art: string
  tile: string
  description: string
  colors: unknown
  sizes: unknown
  deal: boolean | null
  stock_left: number | string | null
  collection: string | null
  image_url: string | null
}

export type CouponRow = {
  code: string
  percent: number | string
  label: string
}

export type StoreSettingsRow = {
  id: string
  free_shipping_from: number | string
  shipping_cost: number | string
}

export type StoreSettings = {
  freeShippingFrom: number
  shippingCost: number
}

// Valores por defecto si Supabase no está configurado o aún no hay fila en
// public.vestia_settings. El administrador puede cambiarlos desde la base.
export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  freeShippingFrom: FREE_SHIPPING_FROM,
  shippingCost: SHIPPING_COST,
}

const ART_KEYS: ArtKey[] = [
  'dress',
  'blazer',
  'shirt',
  'cargo',
  'skirt',
  'hoodie',
  'sneakers',
  'sandals',
  'bag',
  'glasses',
  'top',
  'jacket',
]

const CATEGORIES: Category[] = ['Mujer', 'Calzado', 'Accesorios']

export function mapProductRow(row: ProductRow): Product {
  const price = Number(row.price) || 0
  const oldPriceRaw = row.old_price === null || row.old_price === undefined ? undefined : Number(row.old_price)
  const oldPrice = oldPriceRaw !== undefined && oldPriceRaw > price ? oldPriceRaw : undefined
  const stockRaw = row.stock_left === null || row.stock_left === undefined ? undefined : Number(row.stock_left)
  const stockLeft = stockRaw !== undefined && Number.isFinite(stockRaw) ? stockRaw : undefined

  const colors = Array.isArray(row.colors)
    ? row.colors.flatMap((entry) => {
        if (!entry || typeof entry !== 'object') return []
        const name = (entry as { name?: unknown }).name
        const hex = (entry as { hex?: unknown }).hex
        return typeof name === 'string' && typeof hex === 'string' ? [{ name, hex }] : []
      })
    : []

  const sizes = Array.isArray(row.sizes) ? row.sizes.filter((size): size is string => typeof size === 'string') : []

  return {
    id: row.id,
    name: row.name,
    category: CATEGORIES.includes(row.category as Category) ? (row.category as Category) : 'Mujer',
    price,
    oldPrice,
    rating: Number(row.rating) || 0,
    reviews: Number(row.reviews) || 0,
    art: ART_KEYS.includes(row.art as ArtKey) ? (row.art as ArtKey) : 'dress',
    tile: row.tile || '#f3f0ea',
    description: row.description ?? '',
    colors: colors.length > 0 ? colors : [{ name: 'Único', hex: '#d9d4cb' }],
    sizes: sizes.length > 0 ? sizes : ['Único'],
    deal: Boolean(row.deal),
    stockLeft,
    collection: row.collection === 'nueva' || row.collection === 'esencial' ? row.collection : undefined,
    imageUrl: row.image_url ?? undefined,
  }
}

export function mapCouponRow(row: CouponRow): { code: string; percent: number; label: string } {
  return {
    code: row.code,
    percent: Number(row.percent) || 0,
    label: row.label,
  }
}

export function mapSettingsRow(row: Partial<StoreSettingsRow> | null | undefined): StoreSettings {
  const freeShippingFrom = Number(row?.free_shipping_from)
  const shippingCost = Number(row?.shipping_cost)
  return {
    freeShippingFrom:
      Number.isFinite(freeShippingFrom) && freeShippingFrom >= 0
        ? freeShippingFrom
        : DEFAULT_STORE_SETTINGS.freeShippingFrom,
    shippingCost:
      Number.isFinite(shippingCost) && shippingCost >= 0 ? shippingCost : DEFAULT_STORE_SETTINGS.shippingCost,
  }
}

export function mapAuthUser(
  user: { id: string; email?: string | null; user_metadata?: Record<string, unknown> | null } | null | undefined,
): AuthUser | null {
  if (!user) return null
  const meta = user.user_metadata ?? {}
  const fullName = typeof meta.full_name === 'string' ? meta.full_name.trim() : ''
  const displayName = typeof meta.name === 'string' ? meta.name.trim() : ''
  const email = user.email ?? ''
  const avatarUrl =
    typeof meta.avatar_url === 'string'
      ? meta.avatar_url
      : typeof meta.picture === 'string'
        ? meta.picture
        : null

  return {
    id: user.id,
    email,
    name: fullName || displayName || email.split('@')[0] || 'Cliente',
    avatarUrl,
  }
}

export function orderErrorMessage(message: string): string {
  if (message.includes('invalid_coupon')) return 'El cupón ya no está disponible. Quítalo e inténtalo de nuevo.'
  if (message.includes('product_unavailable')) return 'Una prenda de tu bolsa ya no está disponible. Revisa tu bolsa.'
  if (message.includes('invalid_size') || message.includes('invalid_color')) {
    return 'Una talla o color de tu bolsa ya no está disponible. Revisa tu bolsa.'
  }
  if (message.includes('invalid_name')) return 'Revisa tu nombre completo.'
  if (message.includes('invalid_phone')) return 'Revisa tu teléfono panameño de 8 dígitos.'
  if (message.includes('invalid_email')) return 'Revisa tu correo electrónico.'
  if (message.includes('invalid_province')) return 'Selecciona tu provincia.'
  if (message.includes('invalid_district')) return 'Selecciona tu distrito.'
  if (message.includes('invalid_address')) return 'Detalla mejor tu dirección de entrega.'
  if (message.includes('invalid_reference')) return 'Agrega un punto de referencia para el repartidor.'
  if (message.includes('invalid_quantity')) return 'Revisa las cantidades de tu bolsa.'
  return 'No pudimos registrar tu pedido. Revisa tu conexión e inténtalo de nuevo.'
}
