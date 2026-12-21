import type { ReactNode } from 'react'
import { PREP_CHOICES_SEC } from '../engine/workout.ts'
import { SOUND_PACKS, type Preferences, type ThemeChoice } from '../lib/storage.ts'
import { ChoiceGroup } from './ChoiceGroup.tsx'
import { Sheet } from './Sheet.tsx'
import { SECONDARY } from './styles.ts'
import { Switch } from './Switch.tsx'

const PREP_CHOICES = PREP_CHOICES_SEC.map((value) => ({ value, label: `${value}s` }))
const THEMES = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'system', label: 'System' },
] as const

interface Props {
  open: boolean
  onClose: () => void
  preferences: Preferences
  onChange: (preferences: Preferences) => void
  onTestSound: () => void
  theme: ThemeChoice
  onThemeChange: (theme: ThemeChoice) => void
}

export function SettingsSheet({ open, onClose, preferences, onChange, onTestSound, theme, onThemeChange }: Props) {
  const set = (change: Partial<Preferences>) => onChange({ ...preferences, ...change })
  const muted = preferences.sound === 'mute'

  return (
    <Sheet title="Settings" open={open} onClose={onClose}>
      <Section title="Sound">
        <ChoiceGroup
          label="Sound pack"
          columns={2}
          options={SOUND_PACKS}
          value={preferences.sound}
          onChange={(sound) => {
            set({ sound })
            if (sound !== 'mute') onTestSound()
          }}
        />
        <div className={`mt-3 ${muted ? 'opacity-35' : ''}`} inert={muted}>
          <div className="flex items-center gap-4">
            <label htmlFor="volume" className="text-base font-medium">
              Volume
            </label>
            <input
              id="volume"
              type="range"
              min={0}
              max={100}
              step={5}
              value={preferences.volume}
              onChange={(e) => set({ volume: Number(e.currentTarget.value) })}
              className="volume h-12 min-w-0 flex-1"
            />
          </div>
          <button type="button" onClick={onTestSound} className={`${SECONDARY} mt-1 h-12 w-full text-base`}>
            Test sound
          </button>
          <p className="mt-2 text-sm text-muted">Hear nothing? Check your phone's volume and silent switch.</p>
        </div>
        <div className="mt-3">
          <Switch
            label="Loud / override silent switch"
            note="Overrides iPhone silent switch, but may pause background music."
            checked={preferences.loud}
            onChange={(loud) => set({ loud })}
          />
        </div>
      </Section>

      <Section title="Cues">
        <Switch label="3-2-1 countdown" checked={preferences.ticks} onChange={(ticks) => set({ ticks })} />
        <Switch
          label="Halfway"
          note="At the midpoint of work rounds of 20 seconds or more."
          checked={preferences.halfway}
          onChange={(halfway) => set({ halfway })}
        />
        <Switch
          label="10-second warning"
          note="In work rounds of a minute or more, and in every boxing round."
          checked={preferences.warning}
          onChange={(warning) => set({ warning })}
        />
        <Switch
          label="Flash on phase change"
          note="Pulses the whole screen, so you can follow along on silent."
          checked={preferences.flash}
          onChange={(flash) => set({ flash })}
        />
      </Section>

      <Section title="Get-ready countdown">
        <ChoiceGroup label="Get-ready countdown" options={PREP_CHOICES} value={preferences.prepSec} onChange={(prepSec) => set({ prepSec })} />
        <p className="mt-2 text-sm text-muted">The rest timer always starts right away.</p>
      </Section>

      <Section title="Theme">
        <ChoiceGroup label="Theme" columns={3} options={THEMES} value={theme} onChange={onThemeChange} />
      </Section>
    </Sheet>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-line py-5 first:border-t-0 first:pt-0 last:pb-0">
      <h3 className="mb-3 text-lg font-semibold">{title}</h3>
      {children}
    </section>
  )
}
