import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

const HOLD_MS = 800

interface Props {
  onHold: () => void
  className: string
  children: ReactNode
}

/** A button that only acts after being held, so a stray tap or bump does nothing. */
export function HoldButton({ onHold, className, children }: Props) {
  const [holding, setHolding] = useState(false)
  const timeout = useRef<ReturnType<typeof setTimeout>>(undefined)
  const pressed = useRef(false)

  const begin = () => {
    clearTimeout(timeout.current)
    pressed.current = true
    setHolding(true)
    timeout.current = setTimeout(() => {
      setHolding(false)
      onHold()
    }, HOLD_MS)
  }
  const cancel = () => {
    clearTimeout(timeout.current)
    setHolding(false)
  }
  useEffect(() => () => clearTimeout(timeout.current), [])

  return (
    <button
      type="button"
      data-holding={holding || undefined}
      style={{ '--hold-ms': `${HOLD_MS}ms` } as CSSProperties}
      className={`relative touch-none overflow-hidden ${className}`}
      onPointerDown={(e) => e.button === 0 && begin()}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return
        e.preventDefault() // otherwise a held key fires a stream of clicks
        if (!e.repeat) begin()
      }}
      onKeyUp={(e) => {
        if (e.key !== 'Enter') return
        cancel()
        pressed.current = false
      }}
      onBlur={cancel}
      onClick={() => {
        // A click with no press before it comes from assistive tech, which cannot hold.
        if (!pressed.current) onHold()
        pressed.current = false
      }}
    >
      <span className="hold-progress absolute inset-0 bg-current opacity-20" aria-hidden="true" />
      <span className="relative">{children}</span>
    </button>
  )
}
