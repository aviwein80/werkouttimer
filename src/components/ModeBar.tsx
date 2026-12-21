import { useLayoutEffect, useRef } from 'react'
import { MODES, type Mode } from '../engine/workout.ts'

interface Props {
  mode: Mode
  onChange: (mode: Mode) => void
}

/** The seven modes as large words: one swipeable line on phones, a block of text when there is room. */
export function ModeBar({ mode, onChange }: Props) {
  const bar = useRef<HTMLDivElement>(null)

  // Bring the chosen mode into view. Scrolls the bar only, never the page.
  useLayoutEffect(() => {
    const el = bar.current
    const active = el?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (el && active) el.scrollTo({ left: active.offsetLeft - (el.clientWidth - active.offsetWidth) / 2, behavior: 'smooth' })
  }, [mode])

  return (
    <div
      ref={bar}
      role="group"
      aria-label="Mode"
      className="scroll-row relative mt-5 gap-5 roomy:mt-8 roomy:flex-wrap roomy:gap-x-7 roomy:gap-y-0 short:fade-end short:mt-3 short:gap-4"
    >
      {MODES.map(({ value, label }) => (
        <button
          key={value}
          type="button"
          aria-pressed={mode === value}
          onClick={() => onChange(value)}
          className="condensed h-14 min-w-12 shrink-0 text-[min(2.5rem,11vw)] font-bold whitespace-nowrap text-muted/75 transition-colors aria-pressed:text-ink roomy:h-16 roomy:text-6xl short:text-4xl"
        >
          {label}
        </button>
      ))}
    </div>
  )
}
