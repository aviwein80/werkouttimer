import { MODES, type Mode } from '../engine/workout.ts'
import { CHIP } from './styles.ts'

interface Props {
  mode: Mode
  onChange: (mode: Mode) => void
}

/** All seven modes at once: four on the first row, three on the second, both filling the width. */
export function ModeBar({ mode, onChange }: Props) {
  return (
    <div role="group" aria-label="Mode" className="mt-3 grid grid-cols-12 gap-2 roomy:gap-3 short:mt-2">
      {MODES.map(({ value, label }, i) => (
        <button
          key={value}
          type="button"
          aria-pressed={mode === value}
          onClick={() => onChange(value)}
          className={`${CHIP} chip-solid condensed min-w-0 text-xl font-bold whitespace-nowrap max-[359px]:text-lg roomy:h-16 roomy:text-3xl ${
            i < 4 ? 'col-span-3' : 'col-span-4'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
