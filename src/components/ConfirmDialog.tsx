import { useEffect, useId, useRef } from 'react'
import { PRIMARY, SECONDARY } from './styles.ts'

interface Props {
  open: boolean
  title: string
  note: string
  confirmLabel: string
  cancelLabel: string
  onConfirm: () => void
  onCancel: () => void
}

/** One question, two answers. Escape, or a tap outside, is the same as cancelling. */
export function ConfirmDialog({ open, title, note, confirmLabel, cancelLabel, onConfirm, onCancel }: Props) {
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const el = dialog.current
    if (open && !el?.open) el?.showModal()
    if (!open && el?.open) el.close()
  }, [open])

  return (
    <dialog
      ref={dialog}
      aria-labelledby={id}
      className="confirm"
      onClose={onCancel}
      onClick={(e) => e.target === e.currentTarget && onCancel()}
    >
      <div className="p-5">
        <h2 id={id} className="condensed text-4xl font-bold">
          {title}
        </h2>
        <p className="mt-2 text-base text-muted">{note}</p>
        {/* The safe answer comes first, so it is the one that gets keyboard focus. */}
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button type="button" onClick={onCancel} className={`${SECONDARY} h-16 text-lg`}>
            {cancelLabel}
          </button>
          <button type="button" onClick={onConfirm} className={`${PRIMARY} h-16 text-lg`}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  )
}
