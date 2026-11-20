import { useEffect, useRef, type ReactNode } from 'react'

type Props = {
  open: boolean
  title: string
  children?: ReactNode
  confirmText: string
  busy?: boolean
  error?: string | null
  onConfirm: () => void
  onClose: () => void
}

/**
 * Finestra de confirmació pròpia de l'app (no la del navegador, que Chrome pot bloquejar sense avisar).
 * Fa servir <dialog> amb showModal(): enfosqueix el fons, es tanca amb Esc i manté el focus a dins.
 */
export function ConfirmDialog({ open, title, children, confirmText, busy, error, onConfirm, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (open && !element.open) element.showModal()
    if (!open && element.open) element.close()
  }, [open])

  return (
    <dialog
      ref={dialog}
      className="confirm-dialog"
      aria-labelledby="confirm-dialog-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialog.current) onClose() // clic a fora (al fons fosc)
      }}
    >
      <h2 id="confirm-dialog-title" className="confirm-dialog__title">
        {title}
      </h2>
      {children}
      {error && <p className="form-error">{error}</p>}
      <div className="confirm-dialog__actions">
        <button type="button" className="button" onClick={onClose} disabled={busy}>
          Cancel·lar
        </button>
        <button type="button" className="button confirm-dialog__danger" onClick={onConfirm} disabled={busy}>
          {busy ? 'Traient…' : confirmText}
        </button>
      </div>
    </dialog>
  )
}
