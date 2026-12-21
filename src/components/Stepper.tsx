import { useEffect, useId, useRef, useState } from 'react'
import { clampTo, stepValue, type Range } from '../engine/workout.ts'
import { formatDigits, parseDuration } from '../lib/format.ts'
import { MinusIcon, PlusIcon } from './icons.tsx'

const REPEAT_DELAY_MS = 400
const REPEAT_EVERY_MS = 90

/** What a plain typed number means. Durations also accept m:ss. */
type Unit = 'seconds' | 'minutes' | 'count'

interface Props {
  label: string
  unit: Unit
  value: number
  range: Range
  onChange: (value: number) => void
  /** For modes built around one number: shown large, centred, with no visible label. */
  large?: boolean
}

export function Stepper({ label, unit, value, range, onChange, large = false }: Props) {
  const id = useId()
  /** What is being typed, or null when the field is showing the saved value. */
  const [draft, setDraft] = useState<string | null>(null)
  const isTime = unit !== 'count'
  const plainUnitSec = unit === 'minutes' ? 60 : 1
  const parse = (text: string) =>
    isTime ? parseDuration(text, plainUnitSec) : /^\d{1,3}$/.test(text) ? Number(text) : null
  const shown = isTime ? formatDigits(value, 'm:ss') : String(value)
  const hint = draft !== null && isTime && `in ${unit}`

  const input = (
    <input
      id={id}
      type="text"
      inputMode="numeric"
      enterKeyHint="done"
      autoComplete="off"
      aria-label={isTime ? `${label}, in ${unit}` : label}
      value={draft ?? shown}
      onFocus={(e) => {
        const field = e.currentTarget
        // Whole units are quicker to edit as a plain number, and phone keypads have no colon.
        setDraft(value % plainUnitSec === 0 ? String(value / plainUnitSec) : shown)
        requestAnimationFrame(() => field.select())
      }}
      onChange={(e) => {
        const text = e.currentTarget.value.replace(/[^\d:]/g, '')
        setDraft(text)
        const typed = parse(text)
        if (typed !== null) onChange(clampTo(range, typed))
      }}
      onBlur={() => setDraft(null)}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      className={`condensed min-w-0 flex-1 rounded-lg bg-transparent text-center font-bold outline-none focus:bg-raised ${
        large
          ? 'h-32 text-[min(6.5rem,26vw)] short:h-24 short:text-[5rem]'
          : 'h-14 text-[min(3.25rem,13.5vw)] roomy:text-6xl'
      }`}
    />
  )

  return (
    <div className={large ? 'relative' : 'relative flex items-center'}>
      <label htmlFor={id} className={large ? 'sr-only' : 'w-[min(6rem,20vw)] shrink-0 text-base font-semibold min-[360px]:text-lg short:w-18'}>
        {label}
        {hint && !large && <span className="absolute top-full left-0 -mt-3.5 text-sm font-medium text-muted">{hint}</span>}
      </label>
      <div className="flex min-w-0 flex-1 items-center gap-1">
        <StepButton label={`Less ${label.toLowerCase()}`} direction={-1} {...{ value, range, onChange }} />
        {input}
        <StepButton label={`More ${label.toLowerCase()}`} direction={1} {...{ value, range, onChange }} />
      </div>
      {hint && large && <p className="absolute inset-x-0 top-full -mt-2 text-center text-sm font-medium text-muted">{hint}</p>}
    </div>
  )
}

interface StepButtonProps {
  label: string
  direction: 1 | -1
  value: number
  range: Range
  onChange: (value: number) => void
}

/** Tap for one step, hold to keep going. */
function StepButton({ label, direction, value, range, onChange }: StepButtonProps) {
  const latest = useRef({ value, onChange })
  useEffect(() => {
    latest.current = { value, onChange }
  })
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const repeated = useRef(false)

  const step = () => {
    const { value, onChange } = latest.current
    onChange(stepValue(range, value, direction))
  }
  const begin = () => {
    repeated.current = false
    const again = () => {
      repeated.current = true
      step()
      timer.current = setTimeout(again, REPEAT_EVERY_MS)
    }
    timer.current = setTimeout(again, REPEAT_DELAY_MS)
  }
  const end = () => clearTimeout(timer.current)
  useEffect(() => end, [])

  const atLimit = stepValue(range, value, direction) === value

  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={atLimit}
      onPointerDown={(e) => e.button === 0 && begin()}
      onPointerUp={end}
      onPointerLeave={end}
      onPointerCancel={end}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => {
        if (!repeated.current) step()
        repeated.current = false
      }}
      className="grid size-14 shrink-0 place-items-center rounded-full bg-raised transition-transform active:scale-92 aria-disabled:opacity-35"
    >
      {direction === 1 ? <PlusIcon /> : <MinusIcon />}
    </button>
  )
}
