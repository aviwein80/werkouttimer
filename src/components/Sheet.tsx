import { useEffect, useId, useRef, type ReactNode } from 'react'

interface Props {
  title: string
  open: boolean
  onClose: () => void
  children: ReactNode
}

/**
 * Slides up from the bottom on phones held upright, in from the side everywhere else.
 * A native dialog, so focus stays inside, Escape closes it and the page behind is inert.
 */
export function Sheet({ title, open, onClose, children }: Props) {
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
      className="sheet"
      onClose={onClose}
      // A click that lands on the dialog itself, not its content, is on the backdrop.
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="sheet-panel">
        <header className="flex h-16 shrink-0 items-center justify-between">
          <h2 id={id} className="condensed text-4xl font-bold">
            {title}
          </h2>
          <button type="button" onClick={onClose} className="press glass h-12 rounded-full px-5 text-base font-semibold">
            Close
          </button>
        </header>
        <div className="sheet-scroll">{children}</div>
      </div>
    </dialog>
  )
}
