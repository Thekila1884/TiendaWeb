import { useEffect, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Loader2, Save, Settings, Truck } from 'lucide-react'
import { formatPrice } from '../../data/products'
import type { StoreSettings } from '../../lib/supabase'
import { dbError, round2, type NoticeKind } from './types'

type AdminSettingsProps = {
  client: SupabaseClient
  settings: StoreSettings
  onSettingsChange: (settings: StoreSettings) => void
  onCatalogChanged: () => void
  onNotify: (text: string, kind?: NoticeKind) => void
}

export function AdminSettings({
  client,
  settings,
  onSettingsChange,
  onCatalogChanged,
  onNotify,
}: AdminSettingsProps) {
  const [freeShippingFrom, setFreeShippingFrom] = useState(String(settings.freeShippingFrom))
  const [shippingCost, setShippingCost] = useState(String(settings.shippingCost))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setFreeShippingFrom(String(settings.freeShippingFrom))
    setShippingCost(String(settings.shippingCost))
  }, [settings])

  const parsedFrom = Number(freeShippingFrom.replace(',', '.'))
  const parsedCost = Number(shippingCost.replace(',', '.'))
  const previewFrom = Number.isFinite(parsedFrom) && parsedFrom >= 0 ? round2(parsedFrom) : settings.freeShippingFrom
  const previewCost = Number.isFinite(parsedCost) && parsedCost >= 0 ? round2(parsedCost) : settings.shippingCost

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (saving) return
    setError(null)

    if (freeShippingFrom.trim() === '' || !Number.isFinite(parsedFrom) || parsedFrom < 0) {
      setError('El monto para envío gratis debe ser un número mayor o igual a 0.')
      return
    }
    if (shippingCost.trim() === '' || !Number.isFinite(parsedCost) || parsedCost < 0) {
      setError('El costo de envío debe ser un número mayor o igual a 0.')
      return
    }
    if (parsedFrom > 100000 || parsedCost > 100000) {
      setError('Revisa los montos: parecen demasiado altos.')
      return
    }

    const next: StoreSettings = {
      freeShippingFrom: round2(parsedFrom),
      shippingCost: round2(parsedCost),
    }
    setSaving(true)
    try {
      const { error: saveError } = await client
        .from('vestia_settings')
        .upsert(
          {
            id: 'store',
            free_shipping_from: next.freeShippingFrom,
            shipping_cost: next.shippingCost,
          },
          { onConflict: 'id' },
        )
        .select('id')
        .single()
      if (saveError) {
        setError(dbError(saveError))
        return
      }
      onSettingsChange(next)
      onCatalogChanged()
      onNotify('Configuración de envío actualizada en la tienda.')
    } catch (saveCaught) {
      setError(saveCaught instanceof Error ? saveCaught.message : 'No se pudo guardar la configuración.')
    } finally {
      setSaving(false)
    }
  }

  const dirty =
    round2(Number.isFinite(parsedFrom) ? parsedFrom : -1) !== settings.freeShippingFrom ||
    round2(Number.isFinite(parsedCost) ? parsedCost : -1) !== settings.shippingCost

  return (
    <section className="admin-section" aria-labelledby="admin-settings-title">
      <div className="admin-section__head">
        <div>
          <span className="admin-eyebrow">Configuración</span>
          <h1 id="admin-settings-title">Envíos</h1>
          <p>Define el costo de envío y el monto desde el cual el envío es gratis en todo Panamá.</p>
        </div>
      </div>

      <div className="admin-settings-layout">
        <form className="admin-settings-card" onSubmit={handleSubmit} noValidate>
          <h2><Truck size={18} /> Reglas de envío</h2>
          <div className="admin-form-grid admin-form-grid--2">
            <label className="admin-field">
              <span>Envío gratis desde (USD)</span>
              <input
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={freeShippingFrom}
                onChange={(event) => { setFreeShippingFrom(event.target.value); setError(null) }}
                placeholder="40.00"
              />
              <small className="admin-field__hint">Si el subtotal alcanza o supera este monto, el envío cuesta $0.</small>
            </label>
            <label className="admin-field">
              <span>Costo de envío (USD)</span>
              <input
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={shippingCost}
                onChange={(event) => { setShippingCost(event.target.value); setError(null) }}
                placeholder="4.90"
              />
              <small className="admin-field__hint">Se cobra cuando el subtotal es menor al monto de envío gratis.</small>
            </label>
          </div>

          <div className="admin-callout">
            <Settings size={17} aria-hidden="true" />
            <div>
              <strong>Se aplica al instante en la tienda y en los nuevos pedidos.</strong>
              <p>
                La bolsa, la vista rápida, el anuncio superior y <code>vestia_create_order</code> leen estos valores de{' '}
                <code>vestia_settings</code>. Los pedidos ya registrados conservan el envío con el que se crearon.
              </p>
            </div>
          </div>

          {error && <p className="admin-alert admin-alert--error" role="alert">{error}</p>}

          <div className="admin-form__actions">
            <button type="submit" className="admin-btn admin-btn--primary" disabled={saving || !dirty}>
              {saving ? <Loader2 size={16} className="admin-spin" /> : <Save size={16} />}
              {saving ? 'Guardando…' : 'Guardar configuración'}
            </button>
            {!dirty && <span className="admin-field__hint">Sin cambios pendientes.</span>}
          </div>
        </form>

        <aside className="admin-settings-preview" aria-label="Vista previa de las reglas de envío">
          <span className="admin-eyebrow">Vista previa</span>
          <h3>Así se verá en la tienda</h3>
          <p className="admin-settings-preview__banner">
            {previewFrom > 0 ? `Envío gratis desde ${formatPrice(previewFrom)} en todo Panamá` : 'Envío gratis en todo Panamá'}
          </p>
          <ul>
            <li>
              <span>Compra de {formatPrice(previewFrom > 0 ? previewFrom : 0)} o más</span>
              <strong>Envío gratis</strong>
            </li>
            <li>
              <span>Compra menor a {formatPrice(previewFrom)}</span>
              <strong>{previewCost === 0 ? 'Envío gratis' : `+ ${formatPrice(previewCost)} de envío`}</strong>
            </li>
          </ul>
          <p className="admin-field__hint">
            Rango actual: envío gratis desde {formatPrice(settings.freeShippingFrom)} · costo {formatPrice(settings.shippingCost)}.
          </p>
        </aside>
      </div>
    </section>
  )
}
