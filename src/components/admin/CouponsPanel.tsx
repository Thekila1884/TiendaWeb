import { useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Loader2, Pencil, Plus, Save, Tag, Trash2, X } from 'lucide-react'
import { ConfirmDialog } from './ConfirmDialog'
import { dbError, formatDateOnly, type AdminCoupon, type NoticeKind } from './types'

type CouponsPanelProps = {
  client: SupabaseClient
  coupons: AdminCoupon[]
  loading: boolean
  onReloadCoupons: () => Promise<void> | void
  onNotify: (text: string, kind?: NoticeKind) => void
}

type CouponDraft = { code: string; percent: string; label: string; active: boolean }

type CouponEditor = { editingCode: string | null; draft: CouponDraft }

const COUPON_CODE_RE = /^[A-Z0-9_-]{2,32}$/

export function CouponsPanel({ client, coupons, loading, onReloadCoupons, onNotify }: CouponsPanelProps) {
  const [editor, setEditor] = useState<CouponEditor | null>(null)
  const [editorError, setEditorError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [busyCode, setBusyCode] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<AdminCoupon | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const openNewCoupon = () => {
    setEditorError(null)
    setEditor({ editingCode: null, draft: { code: '', percent: '10', label: '', active: true } })
  }

  const openEditCoupon = (coupon: AdminCoupon) => {
    setEditorError(null)
    setEditor({
      editingCode: coupon.code,
      draft: { code: coupon.code, percent: String(coupon.percent), label: coupon.label, active: coupon.active },
    })
  }

  const patchDraft = (patch: Partial<CouponDraft>) => {
    setEditor((current) => (current ? { ...current, draft: { ...current.draft, ...patch } } : current))
    setEditorError(null)
  }

  const saveCoupon = async (event: FormEvent) => {
    event.preventDefault()
    if (!editor || saving) return
    setEditorError(null)
    const code = editor.draft.code.trim().toUpperCase()
    const percent = Number(editor.draft.percent)
    const label = editor.draft.label.trim()

    if (!COUPON_CODE_RE.test(code)) {
      setEditorError('El código debe tener entre 2 y 32 caracteres: mayúsculas, números, guion o guion bajo.')
      return
    }
    if (!Number.isInteger(percent) || percent < 1 || percent > 100) {
      setEditorError('El porcentaje debe ser un número entero entre 1 y 100.')
      return
    }
    if (label.length < 2) {
      setEditorError('Escribe una etiqueta para identificar el cupón.')
      return
    }

    const payload = { code, percent, label, active: editor.draft.active }
    setSaving(true)
    try {
      const query = editor.editingCode
        ? client.from('vestia_coupons').update(payload).eq('code', editor.editingCode).select('code').single()
        : client.from('vestia_coupons').insert(payload).select('code').single()
      const { error } = await query
      if (error) {
        setEditorError(dbError(error))
        return
      }
      await onReloadCoupons()
      onNotify(editor.editingCode ? 'Cupón actualizado.' : 'Cupón creado.')
      setEditor(null)
    } finally {
      setSaving(false)
    }
  }

  const toggleCoupon = async (coupon: AdminCoupon) => {
    setBusyCode(coupon.code)
    try {
      const { error } = await client
        .from('vestia_coupons')
        .update({ active: !coupon.active })
        .eq('code', coupon.code)
        .select('code')
        .single()
      if (error) {
        onNotify(`No se pudo actualizar el cupón: ${dbError(error)}`, 'error')
        return
      }
      await onReloadCoupons()
      onNotify(coupon.active ? 'Cupón desactivado.' : 'Cupón activado.')
    } finally {
      setBusyCode(null)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return
    setDeleting(true)
    setDeleteError(null)
    try {
      const { error } = await client.from('vestia_coupons').delete().eq('code', deleteTarget.code)
      if (error) {
        setDeleteError(dbError(error))
        return
      }
      const code = deleteTarget.code
      setDeleteTarget(null)
      await onReloadCoupons()
      onNotify(`Cupón ${code} eliminado.`)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="admin-subsection">
      <div className="admin-callout">
        <Tag size={17} aria-hidden="true" />
        <div>
          <strong>Cupones desactivados en la tienda por ahora.</strong>
          <p>
            El campo de cupón no se muestra en la bolsa ni se aplica descuento automático. La tabla y la validación en{' '}
            <code>vestia_create_order</code> siguen activas, así que puedes preparar códigos aquí para cuando decidas reactivarlos.
          </p>
        </div>
      </div>

      <div className="admin-subsection__head">
        <div>
          <h3>Códigos de descuento</h3>
          <p>{coupons.length} cupón{coupons.length === 1 ? '' : 'es'} en la base de datos.</p>
        </div>
        <button type="button" className="admin-btn admin-btn--primary" onClick={openNewCoupon}>
          <Plus size={17} /> Nuevo cupón
        </button>
      </div>

      {loading ? (
        <div className="admin-empty">Cargando cupones…</div>
      ) : coupons.length === 0 ? (
        <div className="admin-empty">
          <strong>No hay cupones creados.</strong>
          <span>Crea uno para tenerlo listo cuando se activen en la tienda.</span>
        </div>
      ) : (
        <div className="admin-coupons-grid">
          {coupons.map((coupon) => {
            const busy = busyCode === coupon.code
            return (
              <article className={`admin-coupon-card${coupon.active ? '' : ' is-inactive'}`} key={coupon.code}>
                <div className="admin-coupon-card__head">
                  <span className="admin-coupon-card__code">{coupon.code}</span>
                  <span className={`admin-badge ${coupon.active ? 'admin-badge--ok' : 'admin-badge--muted'}`}>
                    {coupon.active ? 'Activo' : 'Inactivo'}
                  </span>
                </div>
                <strong>{coupon.percent}% de descuento</strong>
                <p>{coupon.label}</p>
                <small>Creado el {formatDateOnly(coupon.createdAt)}</small>
                <div className="admin-coupon-card__actions">
                  <button
                    type="button"
                    className="admin-btn admin-btn--ghost admin-btn--sm"
                    onClick={() => { void toggleCoupon(coupon) }}
                    disabled={busy}
                  >
                    {coupon.active ? 'Desactivar' : 'Activar'}
                  </button>
                  <button type="button" className="admin-btn admin-btn--ghost admin-btn--sm" onClick={() => openEditCoupon(coupon)}>
                    <Pencil size={15} /> Editar
                  </button>
                  <button
                    type="button"
                    className="admin-icon-btn admin-icon-btn--danger"
                    onClick={() => { setDeleteError(null); setDeleteTarget(coupon) }}
                    aria-label={`Eliminar cupón ${coupon.code}`}
                    title="Eliminar cupón"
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
        <div
          className="admin-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) setEditor(null)
          }}
        >
          <div className="admin-modal admin-coupon-editor" role="dialog" aria-modal="true" aria-labelledby="admin-coupon-title">
            <header className="admin-modal__head">
              <div>
                <span className="admin-modal__eyebrow">Cupones</span>
                <h2 id="admin-coupon-title">{editor.editingCode ? 'Editar cupón' : 'Nuevo cupón'}</h2>
              </div>
              <button type="button" className="admin-modal__close" onClick={() => setEditor(null)} disabled={saving} aria-label="Cerrar">
                <X size={19} />
              </button>
            </header>
            <form className="admin-form" onSubmit={saveCoupon} noValidate>
              <div className="admin-form-grid admin-form-grid--2">
                <label className="admin-field">
                  <span>Código</span>
                  <input
                    value={editor.draft.code}
                    onChange={(event) => patchDraft({ code: event.target.value.toUpperCase() })}
                    placeholder="VESTIA10"
                    disabled={Boolean(editor.editingCode)}
                    autoFocus
                  />
                </label>
                <label className="admin-field">
                  <span>Descuento (%)</span>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    step="1"
                    inputMode="numeric"
                    value={editor.draft.percent}
                    onChange={(event) => patchDraft({ percent: event.target.value })}
                  />
                </label>
                <label className="admin-field admin-field--wide">
                  <span>Etiqueta</span>
                  <input
                    value={editor.draft.label}
                    onChange={(event) => patchDraft({ label: event.target.value })}
                    placeholder="10% de descuento en todo"
                  />
                </label>
              </div>
              <label className="admin-check">
                <input
                  type="checkbox"
                  checked={editor.draft.active}
                  onChange={(event) => patchDraft({ active: event.target.checked })}
                />
                <span>Cupón activo</span>
              </label>
              {editorError && <p className="admin-alert admin-alert--error" role="alert">{editorError}</p>}
              <footer className="admin-modal__foot">
                <button type="button" className="admin-btn admin-btn--ghost" onClick={() => setEditor(null)} disabled={saving}>
                  Cancelar
                </button>
                <button type="submit" className="admin-btn admin-btn--primary" disabled={saving}>
                  {saving ? <Loader2 size={16} className="admin-spin" /> : <Save size={16} />}
                  {saving ? 'Guardando…' : 'Guardar cupón'}
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <ConfirmDialog
          title="Eliminar cupón"
          message={`¿Eliminar el cupón ${deleteTarget.code}? Esta acción no se puede deshacer.`}
          confirmLabel="Eliminar cupón"
          loading={deleting}
          error={deleteError}
          onConfirm={() => { void confirmDelete() }}
          onCancel={() => { if (!deleting) { setDeleteTarget(null); setDeleteError(null) } }}
        />
      )}
    </div>
  )
}
