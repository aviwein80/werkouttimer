import type { ThemeChoice } from '../lib/storage.ts'
import { MoonIcon, SunIcon, SystemIcon } from './icons.tsx'

const CHOICES = [
  { value: 'dark', label: 'Dark', Icon: MoonIcon },
  { value: 'light', label: 'Light', Icon: SunIcon },
  { value: 'system', label: 'Match system', Icon: SystemIcon },
] as const

interface Props {
  theme: ThemeChoice
  onChange: (theme: ThemeChoice) => void
}

export function ThemeToggle({ theme, onChange }: Props) {
  return (
    <div role="group" aria-label="Theme" className="-mr-3 flex">
      {CHOICES.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          aria-label={label}
          title={label}
          aria-pressed={theme === value}
          onClick={() => onChange(value)}
          className="grid size-12 place-items-center rounded-full text-muted/80 transition-colors aria-pressed:text-ink"
        >
          <Icon />
        </button>
      ))}
    </div>
  )
}
