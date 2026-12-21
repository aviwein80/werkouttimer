import { CHIP } from './styles.ts'

interface Props<T extends string | number> {
  label: string
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  columns?: 2 | 3 | 4
}

/** A row of chips where one can be picked. */
export function ChoiceGroup<T extends string | number>({ label, options, value, onChange, columns = 4 }: Props<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`grid gap-2 ${columns === 4 ? 'grid-cols-4' : columns === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={CHIP}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
