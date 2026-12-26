import { AlertTriangle, Loader2, X } from 'lucide-react'

type ConfirmDialogProps = {
  title: string
  message: string
  confirmLabel?: string
  loading?: boolean
  error?: string | null
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel = 'Eliminar',
  loading = false,
  error = null,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <div
      className="admin-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !loading) onCancel()
      }}
    >
      <div className="admin-modal admin-confirm" role="alertdialog" aria-modal="true" aria-labelledby="admin-confirm-title">
        <button type="button" className="admin-modal__close" onClick={onCancel} disabled={loading} aria-label="Cerrar">
          <X size={18} />
        </button>
        <span className="admin-confirm__icon" aria-hidden="true">
          <AlertTriangle size={22} />
        </span>
        <h2 id="admin-confirm-title">{title}</h2>
        <p>{message}</p>
        {error && <p className="admin-alert admin-alert--error" role="alert">{error}</p>}
        <div className="admin-confirm__actions">
          <button type="button" className="admin-btn admin-btn--ghost" onClick={onCancel} disabled={loading}>
            Cancelar
          </button>
          <button type="button" className="admin-btn admin-btn--danger" onClick={onConfirm} disabled={loading}>
            {loading && <Loader2 size={16} className="admin-spin" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
