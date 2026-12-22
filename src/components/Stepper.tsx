import { useEffect, useId, useRef, useState } from 'react'
import { stepValue, type Range } from '../engine/workout.ts'
import { formatDigits } from '../lib/format.ts'
import { readTyped, type Unit } from '../lib/typedInput.ts'
import { MinusIcon, PlusIcon } from './icons.tsx'

const REPEAT_DELAY_MS = 400
const REPEAT_EVERY_MS = 90
/** How long to explain a value that is not what was typed. */
const NOTE_MS = 4000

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
  const input = useRef<HTMLInputElement>(null)
  /** What is being typed, or null when the field is showing the saved value. */
  const [draft, setDraft] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  /** The value before typing began: what an entry that makes no sense goes back to. */
  const before = useRef(value)
  const isTime = unit !== 'count'
  const plainUnitSec = unit === 'minutes' ? 60 : 1
  const shown = isTime ? formatDigits(value, 'm:ss') : String(value)

  useEffect(() => {
    if (!note) return
    const timeout = setTimeout(() => setNote(null), NOTE_MS)
    return () => clearTimeout(timeout)
  }, [note])

  // Limits are only mentioned once typing is over: "1" is a fine start to "15".
  const typed = draft === null ? null : readTyped(draft, unit, range)
  const typingHint = typed && ((typed.value === null && typed.note) || (isTime && `in ${unit}`))
  const hint = typingHint || note

  const step = (next: number) => {
    // Phones can leave the field focused, which would keep showing what was typed.
    input.current?.blur()
    setNote(null)
    onChange(next)
  }

  return (
    <div className={`surface relative ${large ? 'p-2' : 'flex items-center py-2 pr-2 pl-3 max-[359px]:pr-1.5 max-[359px]:pl-2.5 short:py-1'}`}>
      <label htmlFor={id} className={large ? 'sr-only' : 'w-[min(6rem,19.5vw)] shrink-0 text-base font-semibold min-[360px]:text-lg short:w-18'}>
        {label}
      </label>
      <div className="relative flex min-w-0 flex-1 items-center gap-1">
        <StepButton label={`Less ${label.toLowerCase()}`} direction={-1} {...{ value, range }} onChange={step} />
        <input
          ref={input}
          id={id}
          type="text"
          inputMode="numeric"
          enterKeyHint="done"
          autoComplete="off"
          maxLength={8}
          aria-label={isTime ? `${label}, in ${unit}` : label}
          value={draft ?? shown}
          onFocus={(e) => {
            const field = e.currentTarget
            before.current = value
            setNote(null)
            // Whole units are quicker to edit as a plain number, and phone keypads have no colon.
            setDraft(value % plainUnitSec === 0 ? String(value / plainUnitSec) : shown)
            requestAnimationFrame(() => field.select())
          }}
          onChange={(e) => {
            const text = e.currentTarget.value
            setDraft(text)
            // Applied while typing, because tapping Start does not always leave the field first.
            onChange(readTyped(text, unit, range).value ?? before.current)
          }}
          onBlur={() => {
            setNote(typed?.note ?? null)
            setDraft(null)
          }}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className={`condensed min-w-0 flex-1 rounded-lg bg-transparent text-center font-bold outline-none focus:bg-raised ${
            large
              ? 'h-32 text-[min(6.5rem,26vw)] max-[359px]:text-[22vw] short:h-24 short:text-[5rem]'
              : 'h-14 text-[min(3.25rem,13.5vw)] max-[359px]:text-[12vw] roomy:text-6xl'
          }`}
        />
        <StepButton label={`More ${label.toLowerCase()}`} direction={1} {...{ value, range }} onChange={step} />
        <p
          role="status"
          className="pointer-events-none absolute inset-x-0 top-full -mt-3 text-center text-sm leading-5 font-medium whitespace-nowrap text-muted max-[359px]:text-xs short:text-xs short:leading-4"
        >
          {hint}
        </p>
      </div>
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
      className="press key grid size-14 shrink-0 place-items-center rounded-full aria-disabled:opacity-35"
    >
      {direction === 1 ? <PlusIcon /> : <MinusIcon />}
    </button>
  )
}
