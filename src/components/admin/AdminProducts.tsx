import { useEffect, useMemo, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Eye, EyeOff, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { formatPrice, discountPercent, type Category } from '../../data/products'
import { GarmentArt } from '../GarmentArt'
import { ConfirmDialog } from './ConfirmDialog'
import { ProductEditor } from './ProductEditor'
import {
  CATEGORY_OPTIONS,
  EMPTY_PRODUCT_DRAFT,
  dbError,
  productToDraft,
  type AdminProduct,
  type NoticeKind,
  type ProductDraft,
} from './types'

type EditRequest = { product: AdminProduct | null; nonce: number }

type AdminProductsProps = {
  client: SupabaseClient
  products: AdminProduct[]
  loading: boolean
  onReload: () => Promise<void> | void
  onCatalogChanged: () => void
  onNotify: (text: string, kind?: NoticeKind) => void
  editRequest?: EditRequest | null
  onEditRequestHandled?: () => void
}

type EditorState = { key: number; productId: string | null; draft: ProductDraft }

export function AdminProducts({
  client,
  products,
  loading,
  onReload,
  onCatalogChanged,
  onNotify,
  editRequest,
  onEditRequestHandled,
}: AdminProductsProps) {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<'Todas' | Category>('Todas')
  const [status, setStatus] = useState<'Todos' | 'Activos' | 'Ocultos'>('Todos')
  const [editor, setEditor] = useState<EditorState | null>(null)
  const [editorNonce, setEditorNonce] = useState(0)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<AdminProduct | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const openEditor = (product: AdminProduct | null) => {
    setEditorNonce((value) => value + 1)
    setEditor({
      key: editorNonce + 1,
      productId: product?.id ?? null,
      draft: product ? productToDraft(product) : { ...EMPTY_PRODUCT_DRAFT, colors: [{ name: '', hex: '#f2704a' }] },
    })
  }

  useEffect(() => {
    if (!editRequest) return
    openEditor(editRequest.product)
    onEditRequestHandled?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editRequest])

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase()
    return products.filter((product) => {
      if (category !== 'Todas' && product.category !== category) return false
      if (status === 'Activos' && !product.isActive) return false
      if (status === 'Ocultos' && product.isActive) return false
      if (!query) return true
      return `${product.name} ${product.id} ${product.category} ${product.description}`.toLowerCase().includes(query)
    })
  }, [products, search, category, status])

  const toggleActive = async (product: AdminProduct) => {
    setBusyId(product.id)
    try {
      const { error } = await client
        .from('vestia_products')
        .update({ is_active: !product.isActive })
        .eq('id', product.id)
        .select('id')
        .single()
      if (error) {
        onNotify(`No se pudo actualizar el producto: ${dbError(error)}`, 'error')
        return
      }
      await onReload()
      onCatalogChanged()
      onNotify(product.isActive ? 'Producto ocultado de la tienda.' : 'Producto visible en la tienda.')
    } finally {
      setBusyId(null)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return
    setDeleting(true)
    setDeleteError(null)
    try {
      const { error } = await client.from('vestia_products').delete().eq('id', deleteTarget.id)
      if (error) {
        setDeleteError(dbError(error))
        return
      }
      const name = deleteTarget.name
      setDeleteTarget(null)
      await onReload()
      onCatalogChanged()
      onNotify(`Producto «${name}» eliminado.`)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <section className="admin-section" aria-labelledby="admin-products-title">
      <div className="admin-section__head">
        <div>
          <span className="admin-eyebrow">Catálogo</span>
          <h1 id="admin-products-title">Productos</h1>
          <p>Crea, edita, oculta o elimina prendas. Los cambios se reflejan en la tienda al instante.</p>
        </div>
        <button type="button" className="admin-btn admin-btn--primary" onClick={() => openEditor(null)}>
          <Plus size={17} /> Nuevo producto
        </button>
      </div>

      <div className="admin-toolbar">
        <label className="admin-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por nombre, ID o descripción…"
            aria-label="Buscar productos"
          />
        </label>
        <select value={category} onChange={(event) => setCategory(event.target.value as 'Todas' | Category)} aria-label="Filtrar por categoría">
          <option value="Todas">Todas las categorías</option>
          {CATEGORY_OPTIONS.map((option) => (
            <option key={option} value={option}>{option}</option>
          ))}
        </select>
        <select value={status} onChange={(event) => setStatus(event.target.value as 'Todos' | 'Activos' | 'Ocultos')} aria-label="Filtrar por estado">
          <option value="Todos">Todos</option>
          <option value="Activos">Activos</option>
          <option value="Ocultos">Ocultos</option>
        </select>
        <span className="admin-toolbar__count">{filteredProducts.length} de {products.length}</span>
      </div>

      {loading ? (
        <div className="admin-empty">Cargando productos…</div>
      ) : filteredProducts.length === 0 ? (
        <div className="admin-empty">
          <strong>No hay productos con esos filtros.</strong>
          <span>Prueba otra búsqueda o crea un producto nuevo.</span>
        </div>
      ) : (
        <div className="admin-products-grid">
          {filteredProducts.map((product) => {
            const discount = discountPercent({ price: product.price, oldPrice: product.oldPrice ?? undefined })
            const busy = busyId === product.id
            return (
              <article className={`admin-product-card${product.isActive ? '' : ' is-hidden'}`} key={product.id}>
                <div className="admin-product-card__thumb" style={{ backgroundColor: product.tile }}>
                  {product.imageUrl ? (
                    <img src={product.imageUrl} alt="" loading="lazy" />
                  ) : (
                    <GarmentArt art={product.art} label="" />
                  )}
                </div>
                <div className="admin-product-card__body">
                  <div className="admin-product-card__top">
                    <div>
                      <strong>{product.name}</strong>
                      <small>{product.id} · Orden {product.sortOrder}</small>
                    </div>
                    <div className="admin-badges">
                      {!product.isActive && <span className="admin-badge admin-badge--muted">Oculto</span>}
                      {product.deal && <span className="admin-badge admin-badge--offer">Oferta</span>}
                      {discount > 0 && <span className="admin-badge admin-badge--discount">-{discount}%</span>}
                    </div>
                  </div>
                  <div className="admin-product-card__meta">
                    <span className="admin-chip">{product.category}</span>
                    <span className="admin-price">
                      {formatPrice(product.price)}
                      {product.oldPrice !== null && <s>{formatPrice(product.oldPrice)}</s>}
                    </span>
                    <span>Stock: {product.stockLeft === null ? 'abierto' : product.stockLeft}</span>
                  </div>
                </div>
                <div className="admin-product-card__actions">
                  <button
                    type="button"
                    className="admin-btn admin-btn--ghost admin-btn--sm"
                    onClick={() => toggleActive(product)}
                    disabled={busy}
                  >
                    {product.isActive ? <EyeOff size={15} /> : <Eye size={15} />}
                    {product.isActive ? 'Ocultar' : 'Mostrar'}
                  </button>
                  <button type="button" className="admin-btn admin-btn--ghost admin-btn--sm" onClick={() => openEditor(product)}>
                    <Pencil size={15} /> Editar
                  </button>
                  <button
                    type="button"
                    className="admin-icon-btn admin-icon-btn--danger"
                    onClick={() => {
                      setDeleteError(null)
                      setDeleteTarget(product)
                    }}
                    aria-label={`Eliminar ${product.name}`}
                    title="Eliminar producto"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {editor && (
        <ProductEditor
          key={editor.key}
          client={client}
          editingProductId={editor.productId}
          initialDraft={editor.draft}
          onClose={() => setEditor(null)}
          onSaved={onReload}
          onCatalogChanged={onCatalogChanged}
          onNotify={onNotify}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          title="Eliminar producto"
          message={`¿Eliminar «${deleteTarget.name}»? Desaparecerá del catálogo y de favoritos; los pedidos anteriores conservarán su nombre y precio.`}
          confirmLabel="Eliminar producto"
          loading={deleting}
          error={deleteError}
          onConfirm={() => { void confirmDelete() }}
          onCancel={() => { if (!deleting) { setDeleteTarget(null); setDeleteError(null) } }}
        />
      )}
    </section>
  )
}
