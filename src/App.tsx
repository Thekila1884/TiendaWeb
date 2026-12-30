import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  ArrowRight,
  Banknote,
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  LayoutDashboard,
  LogOut,
  Mail,
  MapPin,
  Menu,
  Minus,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  Truck,
  User,
  X,
} from 'lucide-react'
import {
  CATEGORIES,
  PRODUCTS,
  discountPercent,
  formatPrice,
  type Category,
  type Product,
} from './data/products'
import { PANAMA_LOCATIONS, districtsForProvince } from './data/panama'
import { AdminPanel } from './components/admin/AdminPanel'
import { GarmentArt } from './components/GarmentArt'
import { ProductCard } from './components/ProductCard'
import {
  DEFAULT_STORE_SETTINGS,
  isSupabaseConfigured,
  mapAuthUser,
  mapProductRow,
  mapSettingsRow,
  orderErrorMessage,
  supabase,
  type AuthUser,
  type ProductRow,
  type StoreSettings,
  type StoreSettingsRow,
} from './lib/supabase'

type CartItem = { key: string; productId: string; size: string; color: string; qty: number }
type CategoryFilter = 'Todo' | Category
type SortKey = 'destacados' | 'precio-asc' | 'precio-desc' | 'valoracion'
type CheckoutStep = 'cart' | 'delivery' | 'success'

type DeliveryForm = {
  name: string
  phone: string
  email: string
  province: string
  district: string
  corregimiento: string
  address: string
  reference: string
  notes: string
}

type OrderSummary = {
  number: string
  createdAt: string
  items: { name: string; variant: string; qty: number; lineTotal: number }[]
  subtotal: number
  discount: number
  coupon: string | null
  shipping: number
  total: number
  customer: DeliveryForm
  payment: 'Contra entrega'
}

type AccountOrder = {
  number: string
  total: number
  status: string
  createdAt: string
  items: { name: string; qty: number }[]
}

type AccountOrderRow = {
  number: string
  total: number | string
  status: string
  created_at: string
  order_items: { name: string; qty: number | string }[] | null
}

type CreateOrderResult = {
  id: string
  number: string
  createdAt: string
  subtotal: number | string
  discount: number | string
  coupon: string | null
  shipping: number | string
  total: number | string
  items: { name: string; variant: string; qty: number | string; lineTotal: number | string }[]
}

const EMPTY_DELIVERY: DeliveryForm = {
  name: '',
  phone: '',
  email: '',
  province: '',
  district: '',
  corregimiento: '',
  address: '',
  reference: '',
  notes: '',
}

const money = (value: number) => Math.round((value + 1e-9) * 100) / 100

function validateDelivery(form: DeliveryForm) {
  const errors: Partial<Record<keyof DeliveryForm, string>> = {}
  if (form.name.trim().length < 3) {
    errors.name = 'Escribe tu nombre completo.'
  }
  const phoneDigits = form.phone.replace(/\D/g, '').replace(/^507/, '')
  if (!/^[2-8]\d{7}$/.test(phoneDigits)) {
    errors.phone = 'Escribe un teléfono panameño de 8 dígitos (ej. 6000-0000).'
  }
  if (!EMAIL_RE.test(form.email.trim())) {
    errors.email = 'Escribe un correo válido para enviarte la confirmación.'
  }
  if (!form.province) {
    errors.province = 'Selecciona tu provincia.'
  }
  if (!form.district) {
    errors.district = 'Selecciona tu distrito.'
  }
  if (form.address.trim().length < 10) {
    errors.address = 'Detalla calle, edificio o casa, número y barriada.'
  }
  if (form.reference.trim().length < 5) {
    errors.reference = 'Agrega un punto de referencia para el repartidor.'
  }
  return errors
}

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function defaultSize(product: Product) {
  return product.sizes[Math.floor(product.sizes.length / 2)] ?? product.sizes[0] ?? 'Único'
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export default function App() {
  const [cart, setCart] = useState<CartItem[]>(() => readStorage<CartItem[]>('vestia-cart', []))
  const [favorites, setFavorites] = useState<string[]>(() => readStorage<string[]>('vestia-favs', []))
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS)
  const [cartOpen, setCartOpen] = useState(false)
  const [checkoutStep, setCheckoutStep] = useState<CheckoutStep>('cart')
  const [delivery, setDelivery] = useState<DeliveryForm>(EMPTY_DELIVERY)
  const [checkoutErrors, setCheckoutErrors] = useState<Partial<Record<keyof DeliveryForm, string>>>({})
  const [lastOrder, setLastOrder] = useState<OrderSummary | null>(null)
  const [submittingOrder, setSubmittingOrder] = useState(false)
  const [products, setProducts] = useState<Product[]>(PRODUCTS)
  const [menuOpen, setMenuOpen] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const [authUser, setAuthUser] = useState<AuthUser | null>(null)
  const [authBusy, setAuthBusy] = useState(false)
  const [authEmail, setAuthEmail] = useState('')
  const [authNotice, setAuthNotice] = useState<string | null>(null)
  const [authError, setAuthError] = useState<string | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [adminOpen, setAdminOpen] = useState(false)
  const [catalogVersion, setCatalogVersion] = useState(0)
  const [accountOrders, setAccountOrders] = useState<AccountOrder[]>([])
  const [accountOrdersLoading, setAccountOrdersLoading] = useState(false)
  const [ordersVersion, setOrdersVersion] = useState(0)
  const [quickView, setQuickView] = useState<Product | null>(null)
  const [selectedColor, setSelectedColor] = useState(0)
  const [selectedSize, setSelectedSize] = useState('')
  const [selectedQty, setSelectedQty] = useState(1)
  const [search, setSearch] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false)
  const [category, setCategory] = useState<CategoryFilter>('Todo')
  const [sort, setSort] = useState<SortKey>('destacados')
  const [scrolled, setScrolled] = useState(false)
  const [newsletterEmail, setNewsletterEmail] = useState('')
  const [newsletterDone, setNewsletterDone] = useState(false)
  const [newsletterError, setNewsletterError] = useState('')
  const [newsletterSubmitting, setNewsletterSubmitting] = useState(false)
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const toastTimer = useRef<number | undefined>(undefined)

  const showToast = useCallback((message: string) => {
    setToast(message)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 3400)
  }, [])

  const closeCart = useCallback(() => {
    setCartOpen(false)
    if (checkoutStep === 'success') {
      setCheckoutStep('cart')
      setLastOrder(null)
      setDelivery(EMPTY_DELIVERY)
      setCheckoutErrors({})
    }
  }, [checkoutStep])

  useEffect(() => {
    try {
      window.localStorage.setItem('vestia-cart', JSON.stringify(cart))
      window.localStorage.setItem('vestia-favs', JSON.stringify(favorites))
    } catch {
      /* almacenamiento no disponible */
    }
  }, [cart, favorites])

  // Catálogo y configuración de envío desde Supabase (si está configurado). Si
  // falla, se conservan el catálogo y los ajustes locales como respaldo.
  useEffect(() => {
    const client = supabase
    if (!client) return
    let cancelled = false
    const loadStoreData = async () => {
      const [productsResult, settingsResult] = await Promise.all([
        client
          .from('vestia_products')
          .select('id,name,category,price,old_price,rating,reviews,art,tile,description,colors,sizes,deal,stock_left,collection,image_url')
          .eq('is_active', true)
          .order('sort_order', { ascending: true })
          .order('name', { ascending: true }),
        client
          .from('vestia_settings')
          .select('id,free_shipping_from,shipping_cost')
          .eq('id', 'store')
          .maybeSingle(),
      ])
      if (cancelled) return

      if (productsResult.error) {
        console.warn('No se pudo cargar el catálogo desde Supabase:', productsResult.error.message)
      } else if (productsResult.data && productsResult.data.length > 0) {
        setProducts((productsResult.data as ProductRow[]).map(mapProductRow))
      }

      if (settingsResult.error) {
        console.warn('No se pudo cargar la configuración de envío desde Supabase:', settingsResult.error.message)
      } else if (settingsResult.data) {
        setSettings(mapSettingsRow(settingsResult.data as StoreSettingsRow))
      }
    }
    void loadStoreData()
    return () => {
      cancelled = true
    }
  }, [catalogVersion])

  // Sesión de usuario (Google / enlace mágico por correo)
  useEffect(() => {
    const client = supabase
    if (!client) return
    let active = true
    void client.auth.getSession().then(({ data }) => {
      if (active) setAuthUser(mapAuthUser(data.session?.user))
    })
    const { data: subscription } = client.auth.onAuthStateChange((_event, session) => {
      if (active) setAuthUser(mapAuthUser(session?.user))
    })
    return () => {
      active = false
      subscription.subscription.unsubscribe()
    }
  }, [])

  // Detecta si la cuenta tiene permisos de administración (RPC validada por RLS).
  useEffect(() => {
    const client = supabase
    if (!client || !authUser) {
      setIsAdmin(false)
      return
    }
    let cancelled = false
    setIsAdmin(false)
    const checkAdmin = async () => {
      try {
        const { data, error } = await client.rpc('vestia_is_admin')
        if (cancelled) return
        if (error) {
          console.warn('No se pudo verificar el rol de administrador:', error.message)
          setIsAdmin(false)
          return
        }
        setIsAdmin(data === true)
      } catch (error) {
        if (cancelled) return
        console.warn('No se pudo verificar el rol de administrador:', error)
        setIsAdmin(false)
      }
    }
    void checkAdmin()
    return () => {
      cancelled = true
    }
  }, [authUser])

  useEffect(() => {
    if (!isAdmin) setAdminOpen(false)
  }, [isAdmin])

  // Al iniciar sesión: trae favoritos guardados y fusiona los locales.
  useEffect(() => {
    const client = supabase
    if (!client || !authUser) return
    let cancelled = false
    const syncFavorites = async () => {
      const { data, error } = await client.from('vestia_favorites').select('product_id').eq('user_id', authUser.id)
      if (cancelled || error) return
      const remoteIds = (data ?? []).map((row) => String(row.product_id))
      const localFavorites = favorites
      const missing = localFavorites.filter((id) => !remoteIds.includes(id))
      if (missing.length > 0) {
        await client
          .from('vestia_favorites')
          .upsert(
            missing.map((productId) => ({ user_id: authUser.id, product_id: productId })),
            { onConflict: 'user_id,product_id', ignoreDuplicates: true },
          )
      }
      if (!cancelled) setFavorites(Array.from(new Set([...localFavorites, ...remoteIds])))
    }
    void syncFavorites()
    return () => {
      cancelled = true
    }
    // Se ejecuta solo al cambiar de usuario; los favoritos locales se leen una vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser])

  // Últimos pedidos del usuario autenticado (RLS filtra por usuario/correo)
  useEffect(() => {
    const client = supabase
    if (!client || !authUser) {
      setAccountOrders([])
      return
    }
    let cancelled = false
    setAccountOrdersLoading(true)
    const loadOrders = async () => {
      const { data, error } = await client
        .from('vestia_orders')
        .select('number,total,status,created_at,order_items:vestia_order_items(name,qty)')
        .order('created_at', { ascending: false })
        .limit(5)
      if (cancelled) return
      if (!error && data) {
        setAccountOrders(
          (data as AccountOrderRow[]).map((row) => ({
            number: row.number,
            total: Number(row.total) || 0,
            status: row.status,
            createdAt: row.created_at,
            items: (row.order_items ?? []).map((item) => ({ name: item.name, qty: Number(item.qty) || 0 })),
          })),
        )
      }
      setAccountOrdersLoading(false)
    }
    void loadOrders()
    return () => {
      cancelled = true
    }
  }, [authUser, ordersVersion])

  // Baja de suscriptores desde el enlace del correo: /?baja=<token>
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const token = params.get('baja')
    if (!token) return
    params.delete('baja')
    const query = params.toString()
    window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`)
    const client = supabase
    if (!client) {
      showToast('El enlace de baja necesita la conexión con Supabase.')
      return
    }
    void client.rpc('vestia_unsubscribe_newsletter', { p_token: token }).then(({ data, error }) => {
      if (error) showToast('No pudimos procesar la baja. Inténtalo de nuevo.')
      else if (data) showToast('Listo: ya no recibirás correos de ofertas.')
      else showToast('Ese enlace de baja ya no es válido.')
    })
  }, [showToast])

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 32)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const overlayOpen =
    cartOpen || menuOpen || authOpen || Boolean(quickView) || mobileSearchOpen || adminOpen
  useEffect(() => {
    if (!overlayOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [overlayOpen])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || adminOpen) return
      if (quickView) setQuickView(null)
      else if (authOpen) setAuthOpen(false)
      else if (cartOpen) closeCart()
      else if (menuOpen) setMenuOpen(false)
      else if (mobileSearchOpen) setMobileSearchOpen(false)
      else setSearchOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [quickView, authOpen, cartOpen, menuOpen, mobileSearchOpen, adminOpen, closeCart])

  const [timeLeft, setTimeLeft] = useState({ h: '00', m: '00', s: '00' })
  useEffect(() => {
    const tick = () => {
      const now = new Date()
      const end = new Date(now)
      end.setHours(24, 0, 0, 0)
      const diff = Math.max(0, end.getTime() - now.getTime())
      const h = Math.floor(diff / 3_600_000)
      const m = Math.floor((diff % 3_600_000) / 60_000)
      const s = Math.floor((diff % 60_000) / 1000)
      setTimeLeft({
        h: String(h).padStart(2, '0'),
        m: String(m).padStart(2, '0'),
        s: String(s).padStart(2, '0'),
      })
    }
    tick()
    const id = window.setInterval(tick, 1000)
    return () => window.clearInterval(id)
  }, [])

  const openQuickView = (product: Product) => {
    setQuickView(product)
    setSelectedColor(0)
    setSelectedSize(defaultSize(product))
    setSelectedQty(1)
    setSearchOpen(false)
    setMobileSearchOpen(false)
  }

  const addToCart = (product: Product, options?: { size?: string; color?: string; qty?: number }) => {
    const size = options?.size ?? defaultSize(product)
    const color = options?.color ?? product.colors[0]?.name ?? 'Único'
    const qty = options?.qty ?? 1
    const key = `${product.id}|${size}|${color}`
    setCart((current) => {
      const existing = current.find((item) => item.key === key)
      if (existing) return current.map((item) => (item.key === key ? { ...item, qty: item.qty + qty } : item))
      return [...current, { key, productId: product.id, size, color, qty }]
    })
    showToast(`${product.name} se añadió a tu bolsa`)
  }

  const toggleFavorite = (id: string) => {
    const exists = favorites.includes(id)
    setFavorites((current) => (exists ? current.filter((item) => item !== id) : [...current, id]))
    showToast(exists ? 'Quitado de favoritos' : 'Guardado en favoritos')
    const client = supabase
    if (client && authUser) {
      const request = exists
        ? client.from('vestia_favorites').delete().eq('user_id', authUser.id).eq('product_id', id)
        : client.from('vestia_favorites').insert({ user_id: authUser.id, product_id: id })
      void request.then(({ error }) => {
        if (error) console.warn('No se pudo sincronizar el favorito:', error.message)
      })
    }
  }

  const selectCategory = (next: CategoryFilter) => {
    setCategory(next)
    setSearch('')
    setMenuOpen(false)
    window.requestAnimationFrame(() => document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  const scrollTo = (id: string) => {
    setMenuOpen(false)
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const findProduct = (id: string) =>
    products.find((candidate) => candidate.id === id) ?? PRODUCTS.find((candidate) => candidate.id === id)

  const cartDetails = useMemo(
    () =>
      cart
        .map((item) => {
          const product = findProduct(item.productId)
          return product ? { ...item, product } : null
        })
        .filter((item): item is CartItem & { product: Product } => item !== null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cart, products],
  )

  const cartCount = cart.reduce((total, item) => total + item.qty, 0)
  const subtotal = money(cartDetails.reduce((total, item) => total + item.product.price * item.qty, 0))
  const shipping =
    subtotal === 0 || subtotal >= settings.freeShippingFrom ? 0 : settings.shippingCost
  const total = money(subtotal + shipping)
  const missingForFree = money(Math.max(0, settings.freeShippingFrom - subtotal))
  const freeShippingProgress =
    settings.freeShippingFrom > 0
      ? Math.min(100, Math.round((subtotal / settings.freeShippingFrom) * 100))
      : 100
  const freeShippingCopy =
    settings.freeShippingFrom > 0
      ? `Envío gratis desde ${formatPrice(settings.freeShippingFrom)}`
      : 'Envío gratis'

  const updateQty = (key: string, delta: number) => {
    setCart((current) =>
      current
        .map((item) => (item.key === key ? { ...item, qty: item.qty + delta } : item))
        .filter((item) => item.qty > 0),
    )
  }

  const removeItem = (key: string) => setCart((current) => current.filter((item) => item.key !== key))

  const districts = districtsForProvince(delivery.province)

  const updateDelivery = (field: keyof DeliveryForm, value: string) => {
    setDelivery((current) => {
      if (field === 'province') return { ...current, province: value, district: '' }
      return { ...current, [field]: value }
    })
    setCheckoutErrors((current) => {
      const next = { ...current }
      delete next[field]
      if (field === 'province') delete next.district
      return next
    })
  }

  const submitOrder = async (event: FormEvent) => {
    event.preventDefault()
    if (submittingOrder || cartDetails.length === 0) return
    const errors = validateDelivery(delivery)
    setCheckoutErrors(errors)
    if (Object.keys(errors).length > 0) {
      const firstInvalid = (['name', 'phone', 'email', 'province', 'district', 'address', 'reference'] as const).find(
        (field) => errors[field],
      )
      if (firstInvalid) document.getElementById(`delivery-${firstInvalid}`)?.focus()
      showToast('Revisa los datos marcados para completar tu pedido.')
      return
    }

    const customer: DeliveryForm = {
      ...delivery,
      name: delivery.name.trim(),
      phone: delivery.phone.trim(),
      email: delivery.email.trim(),
      address: delivery.address.trim(),
      reference: delivery.reference.trim(),
      notes: delivery.notes.trim(),
    }

    const client = supabase
    let order: OrderSummary

    if (client) {
      setSubmittingOrder(true)
      try {
        const { data, error } = await client.rpc('vestia_create_order', {
          p_payload: {
            items: cartDetails.map((item) => ({
              productId: item.productId,
              size: item.size,
              color: item.color,
              qty: item.qty,
            })),
            customer,
          },
        })
        if (error) {
          showToast(orderErrorMessage(error.message))
          return
        }
        const result = data as CreateOrderResult
        order = {
          number: result.number,
          createdAt: typeof result.createdAt === 'string' ? result.createdAt : new Date().toISOString(),
          items: (result.items ?? []).map((item) => ({
            name: item.name,
            variant: item.variant,
            qty: Number(item.qty),
            lineTotal: Number(item.lineTotal),
          })),
          subtotal: Number(result.subtotal),
          discount: Number(result.discount),
          coupon: result.coupon ?? null,
          shipping: Number(result.shipping),
          total: Number(result.total),
          customer,
          payment: 'Contra entrega',
        }

        // Correo de confirmación con Resend (Edge Function). No bloquea el pedido si falla.
        void client.functions
          .invoke('send-order-confirmation', { body: { orderId: result.id } })
          .then(({ error: emailError }) => {
            if (emailError) console.warn('No se pudo enviar el correo de confirmación:', emailError.message)
          })
          .catch((emailError) => console.warn('No se pudo enviar el correo de confirmación:', emailError))
      } catch (error) {
        console.warn('Error al registrar el pedido:', error)
        showToast('No pudimos registrar tu pedido. Revisa tu conexión e inténtalo de nuevo.')
        return
      } finally {
        setSubmittingOrder(false)
      }
    } else {
      // Modo demo sin Supabase: el pedido queda solo en este navegador.
      const now = new Date()
      const stamp = `${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`
      order = {
        number: `VST-${stamp}-${Math.floor(1000 + Math.random() * 9000)}`,
        createdAt: now.toISOString(),
        items: cartDetails.map((item) => ({
          name: item.product.name,
          variant: `${item.color} · Talla ${item.size}`,
          qty: item.qty,
          lineTotal: money(item.product.price * item.qty),
        })),
        subtotal,
        discount: 0,
        coupon: null,
        shipping,
        total,
        customer,
        payment: 'Contra entrega',
      }

      try {
        const raw = window.localStorage.getItem('vestia-orders')
        const previous = raw ? (JSON.parse(raw) as unknown[]) : []
        window.localStorage.setItem('vestia-orders', JSON.stringify([...previous, order]))
      } catch {
        /* almacenamiento no disponible */
      }
    }

    setLastOrder(order)
    setCart([])
    setCheckoutStep('success')
    if (client && authUser) setOrdersVersion((value) => value + 1)
  }

  const addLook = () => {
    const look = [
      { id: 'vestido-lino', size: 'M', color: 'Coral' },
      { id: 'bolso-tejido', size: 'Único', color: 'Natural' },
      { id: 'sandalias-cuero', size: '37', color: 'Camel' },
    ]
    setCart((current) => {
      let next = [...current]
      for (const piece of look) {
        const product = findProduct(piece.id)
        if (!product) continue
        const key = `${product.id}|${piece.size}|${piece.color}`
        const existing = next.find((item) => item.key === key)
        if (existing) next = next.map((item) => (item.key === key ? { ...item, qty: item.qty + 1 } : item))
        else next.push({ key, productId: product.id, size: piece.size, color: piece.color, qty: 1 })
      }
      return next
    })
    setToast(null)
    setCartOpen(true)
  }

  const normalizedSearch = search.trim().toLowerCase()
  const searchResults = normalizedSearch
    ? products
        .filter((product) =>
          `${product.name} ${product.category} ${product.description}`.toLowerCase().includes(normalizedSearch),
        )
        .slice(0, 5)
    : []

  const visibleProducts = useMemo(() => {
    const matches = products.filter((product) => {
      const inCategory = category === 'Todo' || product.category === category
      const haystack = `${product.name} ${product.category} ${product.description}`.toLowerCase()
      return inCategory && (!normalizedSearch || haystack.includes(normalizedSearch))
    })
    const sorted = [...matches]
    if (sort === 'precio-asc') sorted.sort((a, b) => a.price - b.price)
    if (sort === 'precio-desc') sorted.sort((a, b) => b.price - a.price)
    if (sort === 'valoracion') sorted.sort((a, b) => b.rating - a.rating || b.reviews - a.reviews)
    return sorted
  }, [category, normalizedSearch, sort, products])

  const heroDress = findProduct('vestido-lino') ?? products[0] ?? PRODUCTS[0]
  const heroSneakers = findProduct('zapatillas-urbanas') ?? heroDress
  const heroBag = findProduct('bolso-tejido') ?? heroDress
  const lookProducts = ['vestido-lino', 'bolso-tejido', 'sandalias-cuero']
    .map((id) => findProduct(id))
    .filter((product): product is Product => Boolean(product))
  const lookSubtotal = lookProducts.reduce((sum, product) => sum + product.price, 0)

  const submitNewsletter = async (event: FormEvent) => {
    event.preventDefault()
    if (newsletterSubmitting) return
    const email = newsletterEmail.trim().toLowerCase()
    if (!EMAIL_RE.test(email)) {
      setNewsletterError('Escribe un correo válido para recibir las ofertas.')
      return
    }
    setNewsletterError('')
    const client = supabase
    if (!client) {
      setNewsletterDone(true)
      return
    }
    setNewsletterSubmitting(true)
    try {
      const { error } = await client.rpc('vestia_subscribe_newsletter', { p_email: email, p_source: 'web' })
      if (error) throw error
      setNewsletterDone(true)
      void client.functions
        .invoke('newsletter-welcome', { body: { email } })
        .then(({ error: emailError }) => {
          if (emailError) console.warn('No se pudo enviar el correo de bienvenida:', emailError.message)
        })
        .catch((emailError) => console.warn('No se pudo enviar el correo de bienvenida:', emailError))
    } catch (error) {
      console.warn('No se pudo guardar la suscripción:', error)
      setNewsletterError('No pudimos guardar tu correo. Revisa tu conexión e inténtalo de nuevo.')
    } finally {
      setNewsletterSubmitting(false)
    }
  }

  const openAuthModal = () => {
    setAuthOpen(true)
    setAuthError(null)
    setAuthNotice(null)
  }

  const openAdminPanel = () => {
    if (!isAdmin) return
    setAuthOpen(false)
    setAdminOpen(true)
  }

  const closeAdminPanel = () => {
    setAdminOpen(false)
    setOrdersVersion((value) => value + 1)
  }

  const refreshStoreCatalog = useCallback(() => {
    setCatalogVersion((value) => value + 1)
  }, [])

  const authRedirectUrl = `${window.location.origin}${window.location.pathname}`

  const handleGoogleLogin = async () => {
    setAuthError(null)
    setAuthNotice(null)
    const client = supabase
    if (!client) {
      setAuthOpen(false)
      showToast('Conecta Supabase para activar el acceso con Google.')
      return
    }
    setAuthBusy(true)
    const { error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: authRedirectUrl },
    })
    if (error) {
      setAuthBusy(false)
      setAuthError('No pudimos abrir el acceso con Google. Inténtalo de nuevo.')
    }
  }

  const handleEmailLogin = async (event: FormEvent) => {
    event.preventDefault()
    setAuthError(null)
    setAuthNotice(null)
    const email = authEmail.trim()
    if (!EMAIL_RE.test(email)) {
      setAuthError('Escribe un correo válido.')
      return
    }
    const client = supabase
    if (!client) {
      setAuthOpen(false)
      showToast('Conecta Supabase para activar el acceso por correo.')
      return
    }
    setAuthBusy(true)
    const { error } = await client.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: authRedirectUrl },
    })
    setAuthBusy(false)
    if (error) setAuthError('No pudimos enviar el enlace. Revisa el correo e inténtalo de nuevo.')
    else setAuthNotice('Te enviamos un enlace de acceso a tu correo. Ábrelo en este dispositivo.')
  }

  const handleSignOut = async () => {
    const client = supabase
    if (!client) return
    setAuthBusy(true)
    try {
      await client.auth.signOut()
    } catch (error) {
      console.warn('No se pudo cerrar la sesión:', error)
    }
    setAuthBusy(false)
    setAuthEmail('')
    setAuthNotice(null)
    setAuthError(null)
    setAuthOpen(false)
    setAdminOpen(false)
    setIsAdmin(false)
    showToast('Sesión cerrada')
  }

  const headerSolid = scrolled || menuOpen

  return (
    <div className="page">
      <div className="announce">
        <div className="announce__track">
          <span>{freeShippingCopy} en todo Panamá</span>
          <i aria-hidden="true" />
          <span>Pago contra entrega al recibir tu pedido</span>
          <i aria-hidden="true" />
          <span>Devoluciones fáciles por 30 días</span>
        </div>
      </div>

      <header className={`site-header${headerSolid ? ' is-solid' : ''}`}>
        <div className="container header__inner">
          <button type="button" className="icon-plain header__burger" onClick={() => setMenuOpen(true)} aria-label="Abrir menú">
            <Menu size={23} />
          </button>

          <a className="logo" href="#top" aria-label="Vestia, ir al inicio" onClick={(event) => { event.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>
            Vestia<span>.</span>
          </a>

          <nav className="main-nav" aria-label="Navegación principal">
            <button type="button" onClick={() => { setCategory('Todo'); setSearch(''); scrollTo('catalogo') }}>Nuevo</button>
            {(['Mujer', 'Calzado', 'Accesorios'] as Category[]).map((name) => (
              <button type="button" key={name} onClick={() => selectCategory(name)}>{name}</button>
            ))}
            <button type="button" className="main-nav__deals" onClick={() => scrollTo('ofertas')}>Ofertas</button>
          </nav>

          <div className="header-search">
            <form
              role="search"
              onSubmit={(event) => {
                event.preventDefault()
                setSearchOpen(false)
                scrollTo('catalogo')
              }}
            >
              <Search size={17} aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(event) => { setSearch(event.target.value); setSearchOpen(true) }}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => window.setTimeout(() => setSearchOpen(false), 150)}
                placeholder="Busca vestidos, zapatillas…"
                aria-label="Buscar productos"
              />
              {search && (
                <button type="button" className="header-search__clear" aria-label="Limpiar búsqueda" onMouseDown={(event) => event.preventDefault()} onClick={() => setSearch('')}>
                  <X size={15} />
                </button>
              )}
            </form>

            {searchOpen && normalizedSearch && (
              <div className="search-dropdown">
                {searchResults.length > 0 ? (
                  <>
                    <p className="search-dropdown__title">{searchResults.length} resultado{searchResults.length === 1 ? '' : 's'}</p>
                    {searchResults.map((product) => (
                      <button
                        type="button"
                        key={product.id}
                        className="search-result"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => openQuickView(product)}
                      >
                        <span className="search-result__thumb" style={{ backgroundColor: product.tile }}>
                          {product.imageUrl ? (
                            <img src={product.imageUrl} alt={product.name} loading="lazy" />
                          ) : (
                            <GarmentArt art={product.art} label="" />
                          )}
                        </span>
                        <span className="search-result__text">
                          <strong>{product.name}</strong>
                          <small>{product.category}</small>
                        </span>
                        <span className="search-result__price">{formatPrice(product.price)}</span>
                      </button>
                    ))}
                    <button
                      type="button"
                      className="search-dropdown__all"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => { setSearchOpen(false); scrollTo('catalogo') }}
                    >
                      Ver todos los resultados
                      <ArrowRight size={15} />
                    </button>
                  </>
                ) : (
                  <div className="search-empty">
                    <p>No encontramos nada con “{search.trim()}”.</p>
                    <span>Prueba con “vestido”, “lino” o “zapatillas”.</span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="header__actions">
            <button type="button" className="icon-plain header__search-mobile" onClick={() => setMobileSearchOpen(true)} aria-label="Buscar">
              <Search size={21} />
            </button>
            {isAdmin && (
              <button
                type="button"
                className="header__admin"
                onClick={openAdminPanel}
                aria-label="Abrir panel de administración"
                title="Panel de administración"
              >
                <LayoutDashboard size={19} />
                <span>Panel</span>
              </button>
            )}
            <button
              type="button"
              className="header__account"
              onClick={openAuthModal}
              aria-label={authUser ? `Cuenta de ${authUser.name}` : 'Ingresar a tu cuenta'}
            >
              <User size={20} />
              <span>{authUser ? authUser.name.split(' ')[0] : 'Ingresar'}</span>
            </button>
            <button type="button" className="icon-plain header__fav" onClick={() => { setCategory('Todo'); setSearch(''); scrollTo('catalogo'); showToast(favorites.length ? `Tienes ${favorites.length} favorito${favorites.length === 1 ? '' : 's'}` : 'Toca el corazón de una prenda para guardarla') }} aria-label={`Favoritos (${favorites.length})`}>
              <Heart size={21} />
              {favorites.length > 0 && <span className="count-dot">{favorites.length}</span>}
            </button>
            <button type="button" className="icon-plain header__cart" onClick={() => { setToast(null); setCartOpen(true) }} aria-label={`Abrir bolsa (${cartCount})`}>
              <ShoppingBag size={22} />
              {cartCount > 0 && <span className="count-dot">{cartCount}</span>}
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        <section className="hero" aria-labelledby="hero-title">
          <div className="container hero__inner">
            <div className="hero__copy">
              <h1 id="hero-title">Viste como <em>te sientes.</em></h1>
              <p>Ropa cómoda, colorida y a tu precio. {freeShippingCopy} en todo Panamá.</p>
              <button type="button" className="btn btn--butter" onClick={() => scrollTo('catalogo')}>
                Ver la colección
                <ArrowRight size={18} />
              </button>
            </div>

            <div className="hero__stage" aria-label="Prendas destacadas de la nueva temporada">
              <span className="hero__blob" aria-hidden="true" />
              <button type="button" className="hero-card hero-card--dress" onClick={() => openQuickView(heroDress)} aria-label={`Ver ${heroDress.name}, ${formatPrice(heroDress.price)}`}>
                <GarmentArt art="dress" label="" />
                <span className="hero-card__label">
                  <small>Vestido de lino</small>
                  <strong>{formatPrice(heroDress.price)}</strong>
                </span>
              </button>
              <button type="button" className="hero-card hero-card--sneakers" onClick={() => openQuickView(heroSneakers)} aria-label={`Ver ${heroSneakers.name}, ${formatPrice(heroSneakers.price)}`}>
                <GarmentArt art="sneakers" label="" />
              </button>
              <button type="button" className="hero-card hero-card--bag" onClick={() => openQuickView(heroBag)} aria-label={`Ver ${heroBag.name}, ${formatPrice(heroBag.price)}`}>
                <GarmentArt art="bag" label="" />
              </button>
            </div>
          </div>
        </section>

        <div className="ticker" aria-hidden="true">
          <div className="ticker__track">
            {[0, 1].map((group) => (
              <div className="ticker__group" key={group}>
                <span>Hasta -40% en ofertas del día</span>
                <i>✦</i>
                <span>Pago contra entrega: pagas al recibir tu pedido</span>
                <i>✦</i>
                <span>Devoluciones fáciles por 30 días</span>
                <i>✦</i>
                <span>{freeShippingCopy}</span>
                <i>✦</i>
              </div>
            ))}
          </div>
        </div>

        <section className="section categories" id="categorias" aria-labelledby="categories-title">
          <div className="container">
            <div className="section-heading">
              <h2 id="categories-title">Compra por categoría</h2>
              <button type="button" className="text-link" onClick={() => selectCategory('Todo')}>
                Ver todo
                <ChevronRight size={16} />
              </button>
            </div>
            <div className="category-grid">
              {CATEGORIES.map((item) => (
                <button
                  type="button"
                  key={item.name}
                  className="category-tile"
                  style={{ backgroundColor: item.tile }}
                  onClick={() => selectCategory(item.name)}
                >
                  <span className="category-tile__copy">
                    <strong>{item.name}</strong>
                    <small>{item.note}</small>
                  </span>
                  <GarmentArt art={item.art} label="" className="category-tile__art" />
                  <span className="category-tile__arrow" aria-hidden="true"><ArrowRight size={18} /></span>
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="deals" id="ofertas" aria-labelledby="deals-title">
          <div className="container">
            <div className="deals__head">
              <div>
                <h2 id="deals-title">Ofertas del día</h2>
                <p>Descuentos reales en piezas seleccionadas. Cuando termina el día, cambian los precios.</p>
              </div>
              <div className="countdown" aria-label={`Termina en ${timeLeft.h} horas, ${timeLeft.m} minutos`}>
                <span className="countdown__label">Termina en</span>
                <div className="countdown__boxes">
                  <strong>{timeLeft.h}</strong><small>h</small>
                  <strong>{timeLeft.m}</strong><small>min</small>
                  <strong>{timeLeft.s}</strong><small>s</small>
                </div>
              </div>
            </div>

            <div className="product-grid">
              {products.filter((product) => product.deal).map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  dark
                  favorite={favorites.includes(product.id)}
                  onToggleFavorite={toggleFavorite}
                  onQuickView={openQuickView}
                  onAdd={(item) => addToCart(item)}
                  onView3D={() => setSelectedProduct(product)}
                />
              ))}
            </div>
          </div>
        </section>

        <section className="section catalog" id="catalogo" aria-labelledby="catalog-title">
          <div className="container">
            <div className="catalog__head">
              <div>
                <h2 id="catalog-title">{normalizedSearch ? `Resultados para “${search.trim()}”` : 'Elige tu próximo favorito'}</h2>
                <p>
                  {normalizedSearch
                    ? `${visibleProducts.length} prenda${visibleProducts.length === 1 ? '' : 's'} encontrada${visibleProducts.length === 1 ? '' : 's'}.`
                    : 'Piezas versátiles, tallas para todas y envíos a todo el país.'}
                </p>
              </div>
              <label className="sort-control">
                <span>Ordenar por</span>
                <select value={sort} onChange={(event) => setSort(event.target.value as SortKey)}>
                  <option value="destacados">Destacados</option>
                  <option value="precio-asc">Menor precio</option>
                  <option value="precio-desc">Mayor precio</option>
                  <option value="valoracion">Mejor valorados</option>
                </select>
              </label>
            </div>

            <div className="filter-row">
              {(['Todo', 'Mujer', 'Calzado', 'Accesorios'] as CategoryFilter[]).map((name) => (
                <button
                  type="button"
                  key={name}
                  className={`filter-tab${category === name ? ' is-active' : ''}`}
                  aria-pressed={category === name}
                  onClick={() => setCategory(name)}
                >
                  {name}
                </button>
              ))}
              {normalizedSearch && (
                <button type="button" className="filter-clear" onClick={() => setSearch('')}>
                  Limpiar búsqueda
                  <X size={14} />
                </button>
              )}
            </div>

            {visibleProducts.length > 0 ? (
              <div className="product-grid">
                {visibleProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    favorite={favorites.includes(product.id)}
                    onToggleFavorite={toggleFavorite}
                    onQuickView={openQuickView}
                    onAdd={(item) => addToCart(item)}
                    onView3D={() => setSelectedProduct(product)}
                  />
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <h3>No encontramos prendas con esos filtros</h3>
                <p>Prueba otra categoría o limpia la búsqueda para ver todo el catálogo.</p>
                <button type="button" className="btn btn--ink" onClick={() => { setCategory('Todo'); setSearch('') }}>
                  Ver todo el catálogo
                </button>
              </div>
            )}
          </div>
        </section>

        <section className="look" aria-labelledby="look-title">
          <div className="container look__grid">
            <div className="look__copy">
              <h2 id="look-title">Un look completo, listo para estrenar.</h2>
              <p>Vestido de lino, bolso tejido y sandalias de tiras. Se combinan entre sí para un look completo.</p>
              <ul className="look__list">
                {lookProducts.map((product) => (
                  <li key={product.id}>
                    <button type="button" className="look__item" onClick={() => openQuickView(product)}>
                      <span className="look__thumb" style={{ backgroundColor: product.tile }}>
                        {product.imageUrl ? (
                          <img src={product.imageUrl} alt="" loading="lazy" />
                        ) : (
                          <GarmentArt art={product.art} label="" />
                        )}
                      </span>
                      <span>
                        <strong>{product.name}</strong>
                        <small>{product.category} · {formatPrice(product.price)}</small>
                      </span>
                      <ChevronRight size={17} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
              <div className="look__buy">
                <div className="look__price">
                  <strong>{formatPrice(lookSubtotal)}</strong>
                </div>
                <button type="button" className="btn btn--ink" onClick={addLook}>
                  Añadir look a la bolsa
                  <ShoppingBag size={18} />
                </button>
              </div>
            </div>

            <div className="look__stage" aria-hidden="true">
              <div className="look-tile look-tile--one" style={{ backgroundColor: heroDress.tile }}>
                <GarmentArt art="dress" label="" />
              </div>
              <div className="look-tile look-tile--two" style={{ backgroundColor: heroBag.tile }}>
                <GarmentArt art="bag" label="" />
              </div>
              <div className="look-tile look-tile--three" style={{ backgroundColor: '#d3eadf' }}>
                <GarmentArt art="sandals" label="" />
              </div>
            </div>
          </div>
        </section>

        <section className="newsletter" id="ofertas-correo" aria-labelledby="newsletter-title">
          <div className="container newsletter__grid">
            <div className="newsletter__copy">
              <h2 id="newsletter-title">Las mejores ofertas, antes que nadie.</h2>
              <p>Recibe lanzamientos, descuentos y novedades directo a tu correo. Sin spam, solo moda que vale la pena.</p>
              <ul className="newsletter__perks">
                <li><Sparkles size={17} aria-hidden="true" /> Acceso anticipado a cada temporada</li>
                <li>
                  <Truck size={17} aria-hidden="true" />{' '}
                  {settings.freeShippingFrom > 0 ? `${freeShippingCopy} en tus compras` : 'Envío gratis en tus compras'}
                </li>
              </ul>
            </div>

            {newsletterDone ? (
              <div className="newsletter__success" role="status">
                <span className="newsletter__check"><Check size={24} /></span>
                <h3>Ya estás en la lista.</h3>
                <p>Enviaremos las próximas ofertas a <strong>{newsletterEmail.trim()}</strong>.</p>
              </div>
            ) : (
              <form className="newsletter__form" onSubmit={submitNewsletter} noValidate>
                <label htmlFor="newsletter-email">Tu correo electrónico</label>
                <div className="newsletter__row">
                  <Mail size={19} aria-hidden="true" />
                  <input
                    id="newsletter-email"
                    type="email"
                    autoComplete="email"
                    placeholder="tu@correo.com"
                    value={newsletterEmail}
                    onChange={(event) => { setNewsletterEmail(event.target.value); setNewsletterError('') }}
                    aria-invalid={Boolean(newsletterError)}
                    aria-describedby={newsletterError ? 'newsletter-error' : undefined}
                    disabled={newsletterSubmitting}
                  />
                  <button type="submit" className="btn btn--ink" disabled={newsletterSubmitting}>
                    {newsletterSubmitting ? 'Guardando…' : 'Quiero recibir ofertas'}
                  </button>
                </div>
                {newsletterError && <p className="newsletter__error" id="newsletter-error" role="alert">{newsletterError}</p>}
                <label className="newsletter__consent">
                  <input type="checkbox" defaultChecked />
                  <span>Acepto recibir correos de ofertas de Vestia. Puedo darme de baja cuando quiera.</span>
                </label>
              </form>
            )}
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="container footer__grid">
          <div className="footer__brand">
            <span className="logo logo--footer">Vestia<span>.</span></span>
            <p>Moda pensada para el clima, el ritmo y el presupuesto de Panamá.</p>
            <p className="footer__note">
              {isSupabaseConfigured
                ? 'Catálogo y pedidos guardados con Supabase · Cuenta con Google y ofertas por correo.'
                : 'Diseño de tienda en revisión · Pagos y cuentas se conectan en la siguiente fase.'}
            </p>
          </div>
          <div className="footer__col">
            <h3>Tienda</h3>
            <button type="button" onClick={() => selectCategory('Todo')}>Novedades</button>
            <button type="button" onClick={() => selectCategory('Mujer')}>Mujer</button>
            <button type="button" onClick={() => scrollTo('ofertas')}>Ofertas del día</button>
          </div>
          <div className="footer__col">
            <h3>Ayuda</h3>
            <button type="button" onClick={() => showToast('Envíos a todo Panamá en 2 a 4 días hábiles.')}>Envíos y entregas</button>
            <button type="button" onClick={() => showToast('Tienes 30 días para devolver o cambiar una prenda.')}>Cambios y devoluciones</button>
            <button type="button" onClick={() => showToast('Escríbenos por WhatsApp al 6000-0000 (demo).')}>Contacto</button>
          </div>
          <div className="footer__col">
            <h3>Formas de pago</h3>
            <p className="footer__pay">Pago contra entrega en efectivo al recibir</p>
            <p className="footer__track">Sigue tu pedido y guarda tus favoritos al iniciar sesión con Google.</p>
          </div>
        </div>
        <div className="container footer__bottom">
          <span>© 2026 Vestia · Panamá</span>
          <span>Hecho para comprar fácil y vestir bien.</span>
        </div>
      </footer>

      {/* Bolsa */}
      {cartOpen && (
        <div className="drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeCart() }}>
          <aside className="cart-drawer" role="dialog" aria-modal="true" aria-label="Tu bolsa de compras">
            <header className="cart-drawer__head">
              <div className="cart-drawer__title">
                {checkoutStep === 'delivery' && (
                  <button type="button" className="icon-round cart-drawer__back" onClick={() => setCheckoutStep('cart')} aria-label="Volver a la bolsa">
                    <ChevronLeft size={19} />
                  </button>
                )}
                {checkoutStep === 'cart' && <h2>Tu bolsa <span>({cartCount})</span></h2>}
                {checkoutStep === 'delivery' && <h2>Realizar pedido</h2>}
                {checkoutStep === 'success' && <h2>Pedido realizado</h2>}
              </div>
              <button type="button" className="icon-round" onClick={closeCart} aria-label="Cerrar bolsa"><X size={19} /></button>
            </header>

            {checkoutStep === 'cart' && (
              <>
                {cartDetails.length === 0 ? (
                  <div className="cart-empty">
                    <span className="cart-empty__icon"><ShoppingBag size={30} /></span>
                    <h3>Tu bolsa está vacía</h3>
                    <p>Explora la nueva temporada y guarda lo que te guste.</p>
                    <button type="button" className="btn btn--ink" onClick={() => { closeCart(); scrollTo('catalogo') }}>Ver productos</button>
                  </div>
                ) : (
                  <>
                    <div className="cart-shipping">
                      {missingForFree > 0 ? (
                        <p>Te faltan <strong>{formatPrice(missingForFree)}</strong> para tener envío gratis.</p>
                      ) : (
                        <p><strong>¡Envío gratis desbloqueado!</strong></p>
                      )}
                      <div className="cart-shipping__bar"><span style={{ width: `${freeShippingProgress}%` }} /></div>
                    </div>

                    <ul className="cart-items">
                      {cartDetails.map((item) => (
                        <li key={item.key} className="cart-item">
                          <div className="cart-item__thumb" style={{ backgroundColor: item.product.tile }}>
                            {item.product.imageUrl ? (
                              <img src={item.product.imageUrl} alt={item.product.name} loading="lazy" />
                            ) : (
                              <GarmentArt art={item.product.art} label={item.product.name} />
                            )}
                          </div>
                          <div className="cart-item__body">
                            <div className="cart-item__top">
                              <h3>{item.product.name}</h3>
                              <button type="button" className="icon-plain cart-item__remove" onClick={() => removeItem(item.key)} aria-label={`Quitar ${item.product.name}`}>
                                <Trash2 size={16} />
                              </button>
                            </div>
                            <p className="cart-item__variant">{item.color} · Talla {item.size}</p>
                            <div className="cart-item__bottom">
                              <div className="qty-stepper" aria-label={`Cantidad de ${item.product.name}`}>
                                <button type="button" onClick={() => updateQty(item.key, -1)} aria-label="Quitar una unidad"><Minus size={14} /></button>
                                <span>{item.qty}</span>
                                <button type="button" onClick={() => updateQty(item.key, 1)} aria-label="Añadir una unidad"><Plus size={14} /></button>
                              </div>
                              <strong className="cart-item__price">{formatPrice(item.product.price * item.qty)}</strong>
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>

                    <footer className="cart-summary">
                      <dl>
                        <div><dt>Subtotal</dt><dd>{formatPrice(subtotal)}</dd></div>
                        <div><dt>Envío</dt><dd>{shipping === 0 ? 'Gratis' : formatPrice(shipping)}</dd></div>
                        <div className="cart-summary__total"><dt>Total</dt><dd>{formatPrice(total)}</dd></div>
                      </dl>
                      <button type="button" className="btn btn--accent btn--block" onClick={() => { setToast(null); setCheckoutErrors({}); setCheckoutStep('delivery') }}>
                        Realizar pedido
                        <ArrowRight size={17} />
                      </button>
                      <p className="cart-summary__note"><Banknote size={15} aria-hidden="true" /> Pagas en efectivo cuando recibas tu pedido</p>
                    </footer>
                  </>
                )}
              </>
            )}

            {checkoutStep === 'delivery' && (
              <form className="checkout" onSubmit={submitOrder} noValidate>
                <div className="checkout__body">
                  <div className="checkout__intro">
                    <span className="checkout__intro-icon"><Truck size={19} aria-hidden="true" /></span>
                    <div>
                      <strong>¿Dónde entregamos tu pedido?</strong>
                      <p>Detalla tu ubicación con el mayor detalle posible para que el repartidor llegue sin problemas. Los campos con * son obligatorios.</p>
                    </div>
                  </div>

                  <fieldset className="checkout__group">
                    <legend>Datos de contacto</legend>
                    <div className={`field${checkoutErrors.name ? ' is-invalid' : ''}`}>
                      <label htmlFor="delivery-name">Nombre completo *</label>
                      <input
                        id="delivery-name"
                        type="text"
                        autoComplete="name"
                        placeholder="Ej. Ana Pérez"
                        value={delivery.name}
                        onChange={(event) => updateDelivery('name', event.target.value)}
                        aria-invalid={Boolean(checkoutErrors.name)}
                        aria-describedby={checkoutErrors.name ? 'delivery-name-error' : undefined}
                      />
                      {checkoutErrors.name && <p className="field__error" id="delivery-name-error">{checkoutErrors.name}</p>}
                    </div>

                    <div className={`field${checkoutErrors.phone ? ' is-invalid' : ''}`}>
                      <label htmlFor="delivery-phone">Teléfono / WhatsApp *</label>
                      <input
                        id="delivery-phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        placeholder="Ej. 6000-0000"
                        value={delivery.phone}
                        onChange={(event) => updateDelivery('phone', event.target.value)}
                        aria-invalid={Boolean(checkoutErrors.phone)}
                        aria-describedby={checkoutErrors.phone ? 'delivery-phone-error' : undefined}
                      />
                      {checkoutErrors.phone && <p className="field__error" id="delivery-phone-error">{checkoutErrors.phone}</p>}
                    </div>

                    <div className={`field${checkoutErrors.email ? ' is-invalid' : ''}`}>
                      <label htmlFor="delivery-email">Correo electrónico *</label>
                      <input
                        id="delivery-email"
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        placeholder="tu@correo.com"
                        value={delivery.email}
                        onChange={(event) => updateDelivery('email', event.target.value)}
                        aria-invalid={Boolean(checkoutErrors.email)}
                        aria-describedby={checkoutErrors.email ? 'delivery-email-error' : undefined}
                      />
                      {checkoutErrors.email && <p className="field__error" id="delivery-email-error">{checkoutErrors.email}</p>}
                    </div>
                  </fieldset>

                  <fieldset className="checkout__group">
                    <legend>Dirección de entrega</legend>
                    <div className="field-row">
                      <div className={`field${checkoutErrors.province ? ' is-invalid' : ''}`}>
                        <label htmlFor="delivery-province">Provincia *</label>
                        <select
                          id="delivery-province"
                          autoComplete="address-level1"
                          value={delivery.province}
                          onChange={(event) => updateDelivery('province', event.target.value)}
                          aria-invalid={Boolean(checkoutErrors.province)}
                          aria-describedby={checkoutErrors.province ? 'delivery-province-error' : undefined}
                        >
                          <option value="">Selecciona…</option>
                          {PANAMA_LOCATIONS.map((item) => (
                            <option key={item.province} value={item.province}>{item.province}</option>
                          ))}
                        </select>
                        {checkoutErrors.province && <p className="field__error" id="delivery-province-error">{checkoutErrors.province}</p>}
                      </div>

                      <div className={`field${checkoutErrors.district ? ' is-invalid' : ''}`}>
                        <label htmlFor="delivery-district">Distrito *</label>
                        <select
                          id="delivery-district"
                          autoComplete="address-level2"
                          value={delivery.district}
                          disabled={!delivery.province}
                          onChange={(event) => updateDelivery('district', event.target.value)}
                          aria-invalid={Boolean(checkoutErrors.district)}
                          aria-describedby={checkoutErrors.district ? 'delivery-district-error' : undefined}
                        >
                          <option value="">{delivery.province ? 'Selecciona…' : 'Elige provincia'}</option>
                          {districts.map((district) => (
                            <option key={district} value={district}>{district}</option>
                          ))}
                        </select>
                        {checkoutErrors.district && <p className="field__error" id="delivery-district-error">{checkoutErrors.district}</p>}
                      </div>
                    </div>

                    <div className="field">
                      <label htmlFor="delivery-corregimiento">Corregimiento o barriada <span>(opcional)</span></label>
                      <input
                        id="delivery-corregimiento"
                        type="text"
                        autoComplete="address-level3"
                        placeholder="Ej. Bella Vista, San Francisco…"
                        value={delivery.corregimiento}
                        onChange={(event) => updateDelivery('corregimiento', event.target.value)}
                      />
                    </div>

                    <div className={`field${checkoutErrors.address ? ' is-invalid' : ''}`}>
                      <label htmlFor="delivery-address">Dirección exacta *</label>
                      <textarea
                        id="delivery-address"
                        rows={3}
                        autoComplete="street-address"
                        placeholder="Ej. Calle 50, edificio Park Avenue, apto. 3B, Bella Vista."
                        value={delivery.address}
                        onChange={(event) => updateDelivery('address', event.target.value)}
                        aria-invalid={Boolean(checkoutErrors.address)}
                        aria-describedby={checkoutErrors.address ? 'delivery-address-error' : 'delivery-address-hint'}
                      />
                      {checkoutErrors.address ? (
                        <p className="field__error" id="delivery-address-error">{checkoutErrors.address}</p>
                      ) : (
                        <p className="field__hint" id="delivery-address-hint">Incluye calle, número, edificio o casa y barriada para que el repartidor la ubique fácilmente.</p>
                      )}
                    </div>

                    <div className={`field${checkoutErrors.reference ? ' is-invalid' : ''}`}>
                      <label htmlFor="delivery-reference">Punto de referencia *</label>
                      <textarea
                        id="delivery-reference"
                        rows={2}
                        placeholder="Ej. Frente a la farmacia, casa verde al lado del abasto, portón negro."
                        value={delivery.reference}
                        onChange={(event) => updateDelivery('reference', event.target.value)}
                        aria-invalid={Boolean(checkoutErrors.reference)}
                        aria-describedby={checkoutErrors.reference ? 'delivery-reference-error' : undefined}
                      />
                      {checkoutErrors.reference && <p className="field__error" id="delivery-reference-error">{checkoutErrors.reference}</p>}
                    </div>

                    <div className="field">
                      <label htmlFor="delivery-notes">Indicaciones para la entrega <span>(opcional)</span></label>
                      <textarea
                        id="delivery-notes"
                        rows={2}
                        placeholder="Ej. Entregar después de las 3:00 p. m., tocar el timbre dos veces."
                        value={delivery.notes}
                        onChange={(event) => updateDelivery('notes', event.target.value)}
                      />
                    </div>
                  </fieldset>

                  <div className="checkout__payment">
                    <span className="checkout__payment-icon"><Banknote size={19} aria-hidden="true" /></span>
                    <div>
                      <strong>Pago contra entrega</strong>
                      <p>Pagas en efectivo al repartidor cuando recibas tu pedido. Ten listo <strong>{formatPrice(total)}</strong>. Llega en 2 a 4 días hábiles.</p>
                    </div>
                  </div>
                </div>

                <footer className="cart-summary checkout__foot">
                  <dl>
                    <div><dt>Subtotal</dt><dd>{formatPrice(subtotal)}</dd></div>
                    <div><dt>Envío</dt><dd>{shipping === 0 ? 'Gratis' : formatPrice(shipping)}</dd></div>
                    <div className="cart-summary__total"><dt>Total a pagar al recibir</dt><dd>{formatPrice(total)}</dd></div>
                  </dl>
                  <button type="submit" className="btn btn--accent btn--block" disabled={submittingOrder} aria-busy={submittingOrder}>
                    <Banknote size={17} aria-hidden="true" />
                    {submittingOrder ? 'Registrando pedido…' : `Confirmar pedido · ${formatPrice(total)}`}
                  </button>
                  <p className="cart-summary__note"><MapPin size={14} aria-hidden="true" /> Entrega en 2 a 4 días hábiles</p>
                </footer>
              </form>
            )}

            {checkoutStep === 'success' && lastOrder && (
              <div className="checkout-success">
                <div className="checkout-success__body">
                  <span className="checkout-success__icon"><Check size={26} aria-hidden="true" /></span>
                  <h3>¡Gracias, {lastOrder.customer.name.split(' ')[0]}!</h3>
                  <p>Recibimos tu pedido <strong>{lastOrder.number}</strong>. Te contactaremos al <strong>{lastOrder.customer.phone}</strong> para coordinar la entrega.</p>

                  <div className="checkout-success__card">
                    <p className="checkout-success__label">Resumen del pedido</p>
                    <ul>
                      {lastOrder.items.map((item, index) => (
                        <li key={`${item.name}-${index}`}>
                          <span><strong>{item.qty}×</strong> {item.name}<small>{item.variant}</small></span>
                          <strong>{formatPrice(item.lineTotal)}</strong>
                        </li>
                      ))}
                    </ul>
                    <dl>
                      <div><dt>Subtotal</dt><dd>{formatPrice(lastOrder.subtotal)}</dd></div>
                      {lastOrder.discount > 0 && (
                        <div className="cart-summary__discount">
                          <dt>Descuento{lastOrder.coupon ? ` (${lastOrder.coupon})` : ''}</dt>
                          <dd>-{formatPrice(lastOrder.discount)}</dd>
                        </div>
                      )}
                      <div><dt>Envío</dt><dd>{lastOrder.shipping === 0 ? 'Gratis' : formatPrice(lastOrder.shipping)}</dd></div>
                      <div className="checkout-success__total"><dt>Total contra entrega</dt><dd>{formatPrice(lastOrder.total)}</dd></div>
                    </dl>
                  </div>

                  <div className="checkout-success__address">
                    <p className="checkout-success__label"><MapPin size={15} aria-hidden="true" /> Dirección de entrega</p>
                    <strong>{lastOrder.customer.name}</strong>
                    <span>{lastOrder.customer.address}</span>
                    {lastOrder.customer.corregimiento && <span>{lastOrder.customer.corregimiento}</span>}
                    <span>{lastOrder.customer.district}, {lastOrder.customer.province}</span>
                    <span>Referencia: {lastOrder.customer.reference}</span>
                    {lastOrder.customer.notes && <span>Indicaciones: {lastOrder.customer.notes}</span>}
                    <span>Teléfono: {lastOrder.customer.phone}</span>
                  </div>

                  <div className="checkout-success__pay">
                    <Banknote size={19} aria-hidden="true" />
                    <p><strong>Pago contra entrega</strong>Ten listo {formatPrice(lastOrder.total)} en efectivo. Pagas al repartidor cuando recibas tu pedido.</p>
                  </div>
                </div>

                <footer className="cart-summary checkout__foot">
                  <button type="button" className="btn btn--ink btn--block" onClick={closeCart}>Seguir comprando</button>
                  <p className="cart-summary__note"><ShieldCheck size={14} aria-hidden="true" /> Guarda tu número de pedido: {lastOrder.number}</p>
                </footer>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Menú móvil */}
      {menuOpen && (
        <div className="drawer-backdrop drawer-backdrop--left" onMouseDown={(event) => { if (event.target === event.currentTarget) setMenuOpen(false) }}>
          <aside className="side-menu" role="dialog" aria-modal="true" aria-label="Menú">
            <div className="side-menu__head">
              <span className="logo">Vestia<span>.</span></span>
              <button type="button" className="icon-round" onClick={() => setMenuOpen(false)} aria-label="Cerrar menú"><X size={19} /></button>
            </div>
            <nav className="side-menu__nav" aria-label="Categorías">
              {(['Mujer', 'Calzado', 'Accesorios'] as Category[]).map((name) => (
                <button type="button" key={name} onClick={() => selectCategory(name)}>
                  {name}
                  <ChevronRight size={17} />
                </button>
              ))}
              <button type="button" onClick={() => { setCategory('Todo'); setMenuOpen(false); scrollTo('catalogo') }}>
                Ver todo
                <ChevronRight size={17} />
              </button>
              <button type="button" className="side-menu__deal" onClick={() => { setMenuOpen(false); window.requestAnimationFrame(() => scrollTo('ofertas')) }}>
                Ofertas del día
                <ChevronRight size={17} />
              </button>
            </nav>
            <div className="side-menu__foot">
              {isAdmin && (
                <button type="button" className="btn btn--butter btn--block" onClick={() => { setMenuOpen(false); openAdminPanel() }}>
                  <LayoutDashboard size={17} /> Panel de administración
                </button>
              )}
              <button type="button" className="btn btn--ink btn--block" onClick={() => { setMenuOpen(false); openAuthModal() }}>
                <User size={17} /> {authUser ? `Hola, ${authUser.name.split(' ')[0]}` : 'Ingresar con Google'}
              </button>
              <button type="button" className="btn btn--ghost btn--block" onClick={() => { setMenuOpen(false); setMobileSearchOpen(true) }}>
                <Search size={17} /> Buscar productos
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Búsqueda móvil */}
      {mobileSearchOpen && (
        <div className="search-overlay" role="dialog" aria-modal="true" aria-label="Buscar productos">
          <div className="container search-overlay__head">
            <form role="search" onSubmit={(event) => { event.preventDefault(); setMobileSearchOpen(false); setSearchOpen(false); scrollTo('catalogo') }}>
              <Search size={19} aria-hidden="true" />
              <input
                type="search"
                autoFocus
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Busca vestidos, zapatillas…"
                aria-label="Buscar productos"
              />
              <button type="button" onClick={() => setMobileSearchOpen(false)} aria-label="Cerrar búsqueda"><X size={19} /></button>
            </form>
          </div>
          <div className="container search-overlay__body">
            {normalizedSearch ? (
              searchResults.length > 0 ? (
                searchResults.map((product) => (
                  <button type="button" key={product.id} className="search-result" onClick={() => openQuickView(product)}>
                    <span className="search-result__thumb" style={{ backgroundColor: product.tile }}>
                      {product.imageUrl ? (
                        <img src={product.imageUrl} alt={product.name} loading="lazy" />
                      ) : (
                        <GarmentArt art={product.art} label="" />
                      )}
                    </span>
                    <span className="search-result__text">
                      <strong>{product.name}</strong>
                      <small>{product.category}</small>
                    </span>
                    <span className="search-result__price">{formatPrice(product.price)}</span>
                  </button>
                ))
              ) : (
                <p className="search-overlay__empty">Sin resultados para “{search.trim()}”. Prueba con otra palabra.</p>
              )
            ) : (
              <div className="search-overlay__suggest">
                <p>Búsquedas populares</p>
                {['Vestido', 'Lino', 'Zapatillas', 'Bolso', 'Blazer'].map((term) => (
                  <button type="button" key={term} onClick={() => setSearch(term)}>{term}</button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Vista rápida */}
      {quickView && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setQuickView(null) }}>
          <div className="product-modal" role="dialog" aria-modal="true" aria-label={quickView.name}>
            <button type="button" className="icon-round product-modal__close" onClick={() => setQuickView(null)} aria-label="Cerrar vista rápida"><X size={19} /></button>
            <div className="product-modal__media" style={{ backgroundColor: quickView.tile }}>
              {quickView.imageUrl ? (
                <img src={quickView.imageUrl} alt={quickView.name} />
              ) : (
                <GarmentArt art={quickView.art} label={quickView.name} />
              )}
              {quickView.oldPrice && <span className="product-card__discount">-{discountPercent(quickView)}%</span>}
            </div>
            <div className="product-modal__body">
              <button
                type="button"
                className="icon-round product-modal__close-mobile"
                onClick={() => setQuickView(null)}
                aria-label="Cerrar vista rápida"
              >
                <X size={19} />
              </button>
              <p className="product-modal__cat">{quickView.category}</p>
              <h2>{quickView.name}</h2>
              <div className="product-modal__rating">
                <span className="stars" aria-hidden="true">
                  {[0, 1, 2, 3, 4].map((star) => <Star key={star} size={15} fill="currentColor" strokeWidth={0} />)}
                </span>
                <strong>{quickView.rating.toFixed(1)}</strong>
                <span>· {quickView.reviews} reseñas</span>
              </div>
              <div className="product-modal__price">
                <strong>{formatPrice(quickView.price)}</strong>
                {quickView.oldPrice && <s>{formatPrice(quickView.oldPrice)}</s>}
              </div>
              <p className="product-modal__desc">{quickView.description}</p>

              <div className="option-group">
                <p className="option-group__label">Color: <strong>{quickView.colors[selectedColor]?.name}</strong></p>
                <div className="swatches">
                  {quickView.colors.map((color, index) => (
                    <button
                      type="button"
                      key={color.name}
                      className={`swatch${selectedColor === index ? ' is-active' : ''}`}
                      style={{ backgroundColor: color.hex }}
                      onClick={() => setSelectedColor(index)}
                      aria-label={color.name}
                      aria-pressed={selectedColor === index}
                    />
                  ))}
                </div>
              </div>

              <div className="option-group">
                <p className="option-group__label">Talla</p>
                <div className="sizes">
                  {quickView.sizes.map((size) => (
                    <button
                      type="button"
                      key={size}
                      className={`size-chip${selectedSize === size ? ' is-active' : ''}`}
                      onClick={() => setSelectedSize(size)}
                      aria-pressed={selectedSize === size}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>

              <div className="product-modal__buy">
                <div className="qty-stepper qty-stepper--lg" aria-label="Cantidad">
                  <button type="button" onClick={() => setSelectedQty((quantity) => Math.max(1, quantity - 1))} aria-label="Quitar una unidad"><Minus size={15} /></button>
                  <span>{selectedQty}</span>
                  <button type="button" onClick={() => setSelectedQty((quantity) => Math.min(10, quantity + 1))} aria-label="Añadir una unidad"><Plus size={15} /></button>
                </div>
                <button
                  type="button"
                  className="btn btn--ink product-modal__add"
                  onClick={() => {
                    addToCart(quickView, { size: selectedSize, color: quickView.colors[selectedColor]?.name, qty: selectedQty })
                    setQuickView(null)
                  }}
                >
                  <ShoppingBag size={18} />
                  Añadir · {formatPrice(quickView.price * selectedQty)}
                </button>
              </div>
              <p className="product-modal__delivery">
                <Truck size={16} aria-hidden="true" />
                Llega en 2 a 4 días hábiles · {freeShippingCopy}
              </p>
              <p className="product-modal__returns">
                <RotateCcw size={15} aria-hidden="true" />
                Cambios y devoluciones gratis durante 30 días
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Cuenta e ingreso */}
      {authOpen && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setAuthOpen(false) }}>
          <div className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">
            <button type="button" className="icon-round auth-modal__close" onClick={() => setAuthOpen(false)} aria-label="Cerrar"><X size={19} /></button>
            <span className="logo auth-modal__logo">Vestia<span>.</span></span>

            {authUser ? (
              <>
                <h2 id="auth-title">Hola, {authUser.name.split(' ')[0]}</h2>
                <p>
                  {authUser.email}
                  {isSupabaseConfigured ? ' · Sesión iniciada' : ''}
                </p>
                {isAdmin && (
                  <p className="auth-admin-badge">
                    <ShieldCheck size={15} aria-hidden="true" /> Administrador/a · Puedes gestionar la tienda
                  </p>
                )}
                <div className="auth-account">
                  <div className="auth-account__head">
                    <strong>{isAdmin ? 'Pedidos recientes de la tienda' : 'Mis últimos pedidos'}</strong>
                    <span>
                      {accountOrdersLoading
                        ? 'Cargando…'
                        : accountOrders.length === 0
                          ? 'Aún no tienes pedidos'
                          : `${accountOrders.length} reciente${accountOrders.length === 1 ? '' : 's'}`}
                    </span>
                  </div>
                  {accountOrders.length > 0 && (
                    <ul className="auth-orders">
                      {accountOrders.map((order) => (
                        <li key={order.number}>
                          <div>
                            <strong>{order.number}</strong>
                            <small>
                              {new Date(order.createdAt).toLocaleDateString('es-PA', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                              })}
                              {order.items.length > 0
                                ? ` · ${order.items.map((item) => `${item.qty}× ${item.name}`).join(', ')}`
                                : ''}
                            </small>
                          </div>
                          <span>{formatPrice(order.total)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="auth-account__hint">
                    {isAdmin
                      ? 'Como administrador/a ves los pedidos más recientes de toda la tienda. Gestiona el catálogo y los envíos desde el panel.'
                      : 'Tus favoritos se guardan en tu cuenta y se sincronizan en este dispositivo.'}
                  </p>
                </div>
                {isAdmin && (
                  <button type="button" className="btn btn--accent btn--block auth-modal__admin" onClick={openAdminPanel}>
                    <LayoutDashboard size={17} /> Abrir panel de administración
                  </button>
                )}
                <button type="button" className="btn btn--ink btn--block auth-modal__signout" onClick={handleSignOut} disabled={authBusy}>
                  <LogOut size={17} /> {authBusy ? 'Cerrando sesión…' : 'Cerrar sesión'}
                </button>
              </>
            ) : (
              <>
                <h2 id="auth-title">Entra a tu cuenta</h2>
                <p>Guarda tus favoritos, revisa tus pedidos y recibe ofertas pensadas para ti.</p>
                <button type="button" className="google-button" onClick={handleGoogleLogin} disabled={authBusy}>
                  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                    <path fill="#4285F4" d="M23.5 12.3c0-.9-.1-1.6-.2-2.3H12v4.4h6.5c-.1 1.1-.8 2.7-2.3 3.8l-.1.1 3.4 2.6.2.1c2.1-1.9 3.8-4.9 3.8-8.7Z" />
                    <path fill="#34A853" d="M12 24c3.1 0 5.7-1 7.6-2.8l-3.6-2.8c-1 .7-2.3 1.1-4 1.1-3 0-5.6-2-6.5-4.7h-.1l-3.5 2.7-.1.1C3.7 21.3 7.6 24 12 24Z" />
                    <path fill="#FBBC05" d="M5.5 14.8c-.2-.7-.4-1.5-.4-2.3 0-.8.1-1.6.4-2.3V10L1.8 7.3l-.1.1C.7 9.1 0 11 0 12.5s.7 3.4 1.7 5.1l3.8-2.8Z" />
                    <path fill="#EA4335" d="M12 4.7c2.1 0 3.6.9 4.4 1.7l3.2-3.1C17.7 1.2 15.1 0 12 0 7.6 0 3.7 2.7 1.7 6.6l3.8 2.9C6.4 6.8 9 4.7 12 4.7Z" />
                  </svg>
                  {authBusy ? 'Conectando…' : 'Continuar con Google'}
                </button>
                <div className="auth-modal__divider"><span>o</span></div>
                <form className="auth-modal__email" onSubmit={handleEmailLogin} noValidate>
                  <label className="auth-modal__label" htmlFor="auth-email">Correo electrónico</label>
                  <input
                    id="auth-email"
                    type="email"
                    placeholder="tu@correo.com"
                    autoComplete="email"
                    value={authEmail}
                    onChange={(event) => {
                      setAuthEmail(event.target.value)
                      setAuthError(null)
                      setAuthNotice(null)
                    }}
                  />
                  <button type="submit" className="btn btn--ink btn--block auth-modal__email-submit" disabled={authBusy}>
                    <Mail size={17} /> Recibir enlace de acceso
                  </button>
                </form>
                {authError && <p className="auth-modal__error" role="alert">{authError}</p>}
                {authNotice && <p className="auth-modal__notice" role="status">{authNotice}</p>}
                <p className="auth-modal__note">Sin contraseñas: entra con Google o te enviamos un enlace mágico a tu correo.</p>
                <p className="auth-modal__legal">Al continuar aceptas los términos de uso y la política de privacidad de Vestia.</p>
              </>
            )}
          </div>
        </div>
      )}

      {adminOpen && isAdmin && authUser && supabase && (
        <AdminPanel
          client={supabase}
          user={authUser}
          settings={settings}
          onSettingsChange={setSettings}
          onCatalogChanged={refreshStoreCatalog}
          onClose={closeAdminPanel}
        />
      )}

      {toast && (
        <div className="toast" role="status">
          <span><Check size={16} /></span>
          {toast}
        </div>
      )}
    </div>
  )
}
