import { useState, type ChangeEvent, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Loader2, Plus, Save, Trash2, Upload, X } from 'lucide-react'
import {
  ART_OPTIONS,
  CATEGORY_OPTIONS,
  dbError,
  round2,
  slugify,
  type ColorValue,
  type NoticeKind,
  type ProductDraft,
} from './types'
import { GarmentArt } from '../GarmentArt'

type ProductEditorProps = {
  client: SupabaseClient
  editingProductId: string | null
  initialDraft: ProductDraft
  onClose: () => void
  onSaved: () => Promise<void> | void
  onCatalogChanged: () => void
  onNotify: (text: string, kind?: NoticeKind) => void
}

const HEX_RE = /^#[0-9a-fA-F]{6}$/
const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']

export function ProductEditor({
  client,
  editingProductId,
  initialDraft,
  onClose,
  onSaved,
  onCatalogChanged,
  onNotify,
}: ProductEditorProps) {
  const [draft, setDraft] = useState<ProductDraft>(initialDraft)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)

  const patchDraft = (patch: Partial<ProductDraft>) => {
    setDraft((current) => ({ ...current, ...patch }))
    setError(null)
  }

  const updateColor = (index: number, patch: Partial<ColorValue>) => {
    setDraft((current) => ({
      ...current,
      colors: current.colors.map((color, colorIndex) => (colorIndex === index ? { ...color, ...patch } : color)),
    }))
    setError(null)
  }

  const addColor = () => {
    setDraft((current) => ({ ...current, colors: [...current.colors, { name: '', hex: '#f2704a' }] }))
  }

  const removeColor = (index: number) => {
    setDraft((current) => ({
      ...current,
      colors: current.colors.length <= 1 ? current.colors : current.colors.filter((_, colorIndex) => colorIndex !== index),
    }))
  }

  const handleImageUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    const cleanId = draft.id.trim().toLowerCase()
    if (!ID_RE.test(cleanId)) {
      setError('Define primero un ID válido para el producto antes de subir la imagen.')
      return
    }
    if (!IMAGE_TYPES.includes(file.type)) {
      setError('Formato no permitido. Usa JPG, PNG, WEBP o AVIF.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('La imagen supera el límite de 5 MB.')
      return
    }

    setError(null)
    setUploading(true)
    try {
      const extension = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg'
      const path = `${cleanId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`
      const { error: uploadError } = await client.storage
        .from('vestia-products')
        .upload(path, file, { cacheControl: '3600', upsert: false })
      if (uploadError) {
        setError(`No se pudo subir la imagen: ${uploadError.message}`)
        return
      }
      const { data } = client.storage.from('vestia-products').getPublicUrl(path)
      patchDraft({ imageUrl: data.publicUrl })
      onNotify('Imagen subida correctamente.')
    } catch (uploadError) {
      setError(`No se pudo subir la imagen: ${uploadError instanceof Error ? uploadError.message : 'error inesperado'}`)
    } finally {
      setUploading(false)
    }
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (saving || uploading) return
    setError(null)

    const id = draft.id.trim().toLowerCase()
    const name = draft.name.trim()
    const description = draft.description.trim()
    const imageUrl = draft.imageUrl.trim()
    const price = Number(draft.price.replace(',', '.'))
    const oldPriceRaw = draft.oldPrice.trim()
    const oldPrice = oldPriceRaw === '' ? null : Number(oldPriceRaw.replace(',', '.'))
    const rating = Number(draft.rating.replace(',', '.'))
    const reviews = Number(draft.reviews.replace(',', '.'))
    const stockRaw = draft.stockLeft.trim()
    const stockLeft = stockRaw === '' ? null : Number(stockRaw.replace(',', '.'))
    const sortOrder = Number((draft.sortOrder || '0').replace(',', '.'))

    if (!ID_RE.test(id) || id.length < 2 || id.length > 64) {
      setError('El ID debe usar minúsculas, números y guiones (ej. vestido-lino).')
      return
    }
    if (name.length < 2 || name.length > 140) {
      setError('Escribe un nombre de producto válido.')
      return
    }
    if (!Number.isFinite(price) || price < 0) {
      setError('Escribe un precio válido mayor o igual a 0.')
      return
    }
    if (oldPrice !== null && (!Number.isFinite(oldPrice) || oldPrice < price)) {
      setError('El precio anterior debe ser mayor o igual al precio actual.')
      return
    }
    if (!Number.isFinite(rating) || rating < 0 || rating > 5) {
      setError('La valoración debe estar entre 0 y 5.')
      return
    }
    if (!Number.isInteger(reviews) || reviews < 0) {
      setError('Las reseñas deben ser un número entero mayor o igual a 0.')
      return
    }
    if (stockLeft !== null && (!Number.isInteger(stockLeft) || stockLeft < 0)) {
      setError('El stock debe ser un número entero mayor o igual a 0 (o dejarse vacío).')
      return
    }
    if (!Number.isInteger(sortOrder)) {
      setError('El orden debe ser un número entero.')
      return
    }
    if (!HEX_RE.test(draft.tile.trim())) {
      setError('El color de fondo debe tener formato hexadecimal (#ffd9c9).')
      return
    }
    if (imageUrl && !/^https?:\/\//i.test(imageUrl)) {
      setError('La URL de la imagen debe comenzar con http:// o https://.')
      return
    }

    const sizes = Array.from(
      new Set(
        draft.sizes
          .split(/[,\n]/)
          .map((size) => size.trim())
          .filter(Boolean),
      ),
    )
    if (sizes.length === 0) {
      setError('Agrega al menos una talla (por ejemplo: S, M, L).')
      return
    }

    const rawColors = draft.colors
      .map((color) => ({ name: color.name.trim(), hex: color.hex.trim().toLowerCase() }))
      .filter((color) => color.name !== '' || color.hex !== '')
    if (rawColors.length === 0) {
      setError('Agrega al menos un color con nombre y código hexadecimal.')
      return
    }
    if (rawColors.some((color) => color.name === '' || !HEX_RE.test(color.hex))) {
      setError('Cada color necesita nombre y código hexadecimal válido (#f2704a).')
      return
    }

    const payload = {
      id,
      name,
      category: draft.category,
      price: round2(price),
      old_price: oldPrice === null ? null : round2(oldPrice),
      rating: Math.round(rating * 10) / 10,
      reviews,
      art: draft.art,
      tile: draft.tile.trim().toLowerCase(),
      description,
      colors: rawColors,
      sizes,
      deal: draft.deal,
      stock_left: stockLeft,
      collection: draft.collection || null,
      sort_order: sortOrder,
      image_url: imageUrl || null,
      is_active: draft.isActive,
    }

    setSaving(true)
    try {
      const query = editingProductId
        ? client.from('vestia_products').update(payload).eq('id', editingProductId).select('id').single()
        : client.from('vestia_products').insert(payload).select('id').single()
      const { error: saveError } = await query
      if (saveError) {
        setError(dbError(saveError))
        return
      }
      await onSaved()
      onCatalogChanged()
      onNotify(editingProductId ? 'Producto actualizado.' : 'Producto creado.')
      onClose()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'No se pudo guardar el producto.')
    } finally {
      setSaving(false)
    }
  }

  const previewImage = draft.imageUrl.trim()
  const previewTile = HEX_RE.test(draft.tile.trim()) ? draft.tile.trim() : '#f3f0ea'

  return (
    <div
      className="admin-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving && !uploading) onClose()
      }}
    >
      <div className="admin-modal admin-product-editor" role="dialog" aria-modal="true" aria-labelledby="admin-product-editor-title">
        <header className="admin-modal__head">
          <div>
            <span className="admin-modal__eyebrow">{editingProductId ? 'Editar producto' : 'Nuevo producto'}</span>
            <h2 id="admin-product-editor-title">{draft.name.trim() || 'Producto sin nombre'}</h2>
          </div>
          <button type="button" className="admin-modal__close" onClick={onClose} disabled={saving || uploading} aria-label="Cerrar">
            <X size={19} />
          </button>
        </header>

        <form className="admin-product-form" onSubmit={handleSubmit} noValidate>
          <div className="admin-product-form__layout">
            <div className="admin-product-form__fields">
              <section className="admin-form-section">
                <h3>Información principal</h3>
                <div className="admin-form-grid admin-form-grid--2">
                  <label className="admin-field admin-field--wide">
                    <span>Nombre del producto</span>
                    <input
                      value={draft.name}
                      onChange={(event) => patchDraft({ name: event.target.value })}
                      onBlur={() => {
                        if (!editingProductId && !draft.id.trim() && draft.name.trim()) {
                          patchDraft({ id: slugify(draft.name) })
                        }
                      }}
                      placeholder="Vestido midi de lino"
                      autoFocus
                    />
                  </label>
                  <label className="admin-field">
                    <span>ID / slug</span>
                    <input
                      value={draft.id}
                      onChange={(event) => patchDraft({ id: event.target.value.toLowerCase() })}
                      placeholder="vestido-lino"
                      disabled={Boolean(editingProductId)}
                    />
                  </label>
                  <label className="admin-field">
                    <span>Categoría</span>
                    <select
                      value={draft.category}
                      onChange={(event) => patchDraft({ category: event.target.value as ProductDraft['category'] })}
                    >
                      {CATEGORY_OPTIONS.map((category) => (
                        <option key={category} value={category}>{category}</option>
                      ))}
                    </select>
                  </label>
                  <label className="admin-field admin-field--wide">
                    <span>Descripción</span>
                    <textarea
                      rows={3}
                      value={draft.description}
                      onChange={(event) => patchDraft({ description: event.target.value })}
                      placeholder="Describe el corte, la tela y cómo queda."
                    />
                  </label>
                </div>
              </section>

              <section className="admin-form-section">
                <h3>Precios y oferta</h3>
                <div className="admin-form-grid admin-form-grid--3">
                  <label className="admin-field">
                    <span>Precio actual (USD)</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      inputMode="decimal"
                      value={draft.price}
                      onChange={(event) => patchDraft({ price: event.target.value })}
                      placeholder="24.90"
                    />
                  </label>
                  <label className="admin-field">
                    <span>Precio anterior (opcional)</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      inputMode="decimal"
                      value={draft.oldPrice}
                      onChange={(event) => patchDraft({ oldPrice: event.target.value })}
                      placeholder="39.90"
                    />
                  </label>
                  <label className="admin-field">
                    <span>Colección</span>
                    <select
                      value={draft.collection}
                      onChange={(event) => patchDraft({ collection: event.target.value as ProductDraft['collection'] })}
                    >
                      <option value="">Sin colección</option>
                      <option value="nueva">Nueva</option>
                      <option value="esencial">Esencial</option>
                    </select>
                  </label>
                </div>
                <label className="admin-check">
                  <input
                    type="checkbox"
                    checked={draft.deal}
                    onChange={(event) => patchDraft({ deal: event.target.checked })}
                  />
                  <span>Mostrar en Ofertas</span>
                </label>
                <p className="admin-field__hint">
                  Si defines un precio anterior mayor al actual, la tienda mostrará el porcentaje de descuento.
                </p>
              </section>

              <section className="admin-form-section">
                <h3>Inventario y valoración</h3>
                <div className="admin-form-grid admin-form-grid--4">
                  <label className="admin-field">
                    <span>Stock restante</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      inputMode="numeric"
                      value={draft.stockLeft}
                      onChange={(event) => patchDraft({ stockLeft: event.target.value })}
                      placeholder="Vacío = disponible"
                    />
                  </label>
                  <label className="admin-field">
                    <span>Valoración (0–5)</span>
                    <input
                      type="number"
                      min="0"
                      max="5"
                      step="0.1"
                      value={draft.rating}
                      onChange={(event) => patchDraft({ rating: event.target.value })}
                    />
                  </label>
                  <label className="admin-field">
                    <span>Reseñas</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={draft.reviews}
                      onChange={(event) => patchDraft({ reviews: event.target.value })}
                    />
                  </label>
                  <label className="admin-field">
                    <span>Orden</span>
                    <input
                      type="number"
                      step="1"
                      value={draft.sortOrder}
                      onChange={(event) => patchDraft({ sortOrder: event.target.value })}
                    />
                  </label>
                </div>
              </section>

              <section className="admin-form-section">
                <h3>Tallas y colores</h3>
                <label className="admin-field">
                  <span>Tallas (separadas por coma)</span>
                  <input
                    value={draft.sizes}
                    onChange={(event) => patchDraft({ sizes: event.target.value })}
                    placeholder="XS, S, M, L, XL"
                  />
                </label>
                <div className="admin-colors">
                  {draft.colors.map((color, index) => (
                    <div className="admin-color-row" key={index}>
                      <input
                        type="color"
                        className="admin-color-input"
                        value={HEX_RE.test(color.hex) ? color.hex : '#f2704a'}
                        onChange={(event) => updateColor(index, { hex: event.target.value })}
                        aria-label={`Color ${index + 1}`}
                      />
                      <input
                        value={color.name}
                        onChange={(event) => updateColor(index, { name: event.target.value })}
                        placeholder="Nombre (Coral)"
                        aria-label={`Nombre del color ${index + 1}`}
                      />
                      <input
                        value={color.hex}
                        onChange={(event) => updateColor(index, { hex: event.target.value })}
                        placeholder="#f2704a"
                        maxLength={7}
                        aria-label={`Hex del color ${index + 1}`}
                      />
                      <button
                        type="button"
                        className="admin-icon-btn"
                        onClick={() => removeColor(index)}
                        disabled={draft.colors.length <= 1}
                        aria-label={`Quitar color ${index + 1}`}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                  <button type="button" className="admin-btn admin-btn--ghost admin-btn--sm" onClick={addColor}>
                    <Plus size={15} /> Añadir color
                  </button>
                </div>
              </section>

              <section className="admin-form-section">
                <h3>Apariencia e imagen</h3>
                <div className="admin-form-grid admin-form-grid--2">
                  <label className="admin-field">
                    <span>Ilustración de respaldo</span>
                    <select
                      value={draft.art}
                      onChange={(event) => patchDraft({ art: event.target.value as ProductDraft['art'] })}
                    >
                      {ART_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="admin-field">
                    <span>Color de fondo (hex)</span>
                    <div className="admin-inline-color">
                      <input
                        type="color"
                        className="admin-color-input"
                        value={HEX_RE.test(draft.tile) ? draft.tile : '#ffd9c9'}
                        onChange={(event) => patchDraft({ tile: event.target.value })}
                        aria-label="Color de fondo"
                      />
                      <input
                        value={draft.tile}
                        onChange={(event) => patchDraft({ tile: event.target.value })}
                        placeholder="#ffd9c9"
                        maxLength={7}
                      />
                    </div>
                  </label>
                  <label className="admin-field admin-field--wide">
                    <span>URL de la imagen (opcional)</span>
                    <input
                      value={draft.imageUrl}
                      onChange={(event) => patchDraft({ imageUrl: event.target.value })}
                      placeholder="https://..."
                    />
                  </label>
                </div>
                <div className="admin-upload">
                  <label className={`admin-btn admin-btn--ghost admin-btn--sm${uploading ? ' is-disabled' : ''}`}>
                    {uploading ? <Loader2 size={15} className="admin-spin" /> : <Upload size={15} />}
                    {uploading ? 'Subiendo…' : 'Subir imagen'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      onChange={handleImageUpload}
                      disabled={uploading}
                      hidden
                    />
                  </label>
                  {draft.imageUrl && (
                    <button type="button" className="admin-btn admin-btn--ghost admin-btn--sm" onClick={() => patchDraft({ imageUrl: '' })}>
                      Quitar imagen
                    </button>
                  )}
                  <span className="admin-field__hint">JPG, PNG, WEBP o AVIF · máx. 5 MB. Bucket público `vestia-products`.</span>
                </div>
              </section>

              <section className="admin-form-section">
                <h3>Publicación</h3>
                <label className="admin-check">
                  <input
                    type="checkbox"
                    checked={draft.isActive}
                    onChange={(event) => patchDraft({ isActive: event.target.checked })}
                  />
                  <span>Producto activo y visible en la tienda</span>
                </label>
              </section>
            </div>

            <aside className="admin-product-preview" aria-label="Vista previa del producto">
              <span className="admin-product-preview__label">Vista previa</span>
              <div className="admin-product-preview__media" style={{ backgroundColor: previewTile }}>
                {previewImage ? (
                  <img src={previewImage} alt="" />
                ) : (
                  <GarmentArt art={draft.art} label={draft.name || 'Producto'} />
                )}
              </div>
              <strong>{draft.name.trim() || 'Nombre del producto'}</strong>
              <span className="admin-product-preview__meta">
                {draft.category} · {draft.collection === 'nueva' ? 'Nueva' : draft.collection === 'esencial' ? 'Esencial' : 'Sin colección'}
              </span>
              <div className="admin-product-preview__price">
                <span>${draft.price || '0.00'}</span>
                {draft.oldPrice && <s>${draft.oldPrice}</s>}
              </div>
              {draft.deal && <span className="admin-badge admin-badge--offer">En oferta</span>}
              {!draft.isActive && <span className="admin-badge admin-badge--muted">Oculto</span>}
            </aside>
          </div>

          {error && <p className="admin-alert admin-alert--error" role="alert">{error}</p>}

          <footer className="admin-modal__foot">
            <button type="button" className="admin-btn admin-btn--ghost" onClick={onClose} disabled={saving || uploading}>
              Cancelar
            </button>
            <button type="submit" className="admin-btn admin-btn--primary" disabled={saving || uploading}>
              {saving ? <Loader2 size={16} className="admin-spin" /> : <Save size={16} />}
              {saving ? 'Guardando…' : editingProductId ? 'Guardar cambios' : 'Crear producto'}
            </button>
          </footer>
        </form>
      </div>
    </div>
  )
}
