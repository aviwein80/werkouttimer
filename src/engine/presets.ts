import { formatDigits } from '../lib/format.ts'
import { applyConfig, currentConfig, MODE_LABEL, TABATA, type ModeConfig, type WorkoutSettings } from './workout.ts'

export interface Preset {
  id: string
  name: string
  config: ModeConfig
}

export const MAX_NAME_LENGTH = 40

/** Given to a first-time visitor. After that the library is theirs, even if emptied. */
export const STARTER_PRESETS: Preset[] = [
  { id: 'starter-tabata', name: 'Classic Tabata', config: { mode: 'tabata', settings: TABATA } },
  {
    id: 'starter-hiit',
    name: '40/20 HIIT',
    config: { mode: 'intervals', settings: { workSec: 40, restSec: 20, rounds: 10, skipFinalRest: true } },
  },
  { id: 'starter-emom', name: '10-Min EMOM', config: { mode: 'emom', settings: { everySec: 60, rounds: 10 } } },
  { id: 'starter-amrap', name: '12-Min AMRAP', config: { mode: 'amrap', settings: { capSec: 720 } } },
  {
    id: 'starter-boxing',
    name: '3×3 Boxing',
    config: { mode: 'boxing', settings: { workSec: 180, restSec: 60, rounds: 3, bell: true } },
  },
  { id: 'starter-rest', name: '90s Rest', config: { mode: 'rest', settings: { restSec: 90 } } },
]

/** Save the current setup at the top of the list. A blank name gets a sensible one. */
export function addPreset(presets: Preset[], settings: WorkoutSettings, name: string, id: string): Preset[] {
  const config = currentConfig(settings)
  return [{ id, name: cleanName(name) || suggestName(config), config }, ...presets]
}

/** A blank new name keeps the old one. */
export function renamePreset(presets: Preset[], id: string, name: string): Preset[] {
  return presets.map((p) => (p.id === id ? { ...p, name: cleanName(name) || p.name } : p))
}

export function deletePreset(presets: Preset[], id: string): Preset[] {
  return presets.filter((p) => p.id !== id)
}

/** One line on what a preset will run, for example "0:20 work, 0:10 rest, 8 rounds". */
export function describeConfig(config: ModeConfig): string {
  switch (config.mode) {
    case 'intervals':
    case 'tabata':
    case 'boxing': {
      const { workSec, restSec, rounds } = config.settings
      return `${clock(workSec)} work, ${restSec > 0 ? clock(restSec) : 'no'} rest, ${plural(rounds, 'round')}`
    }
    case 'emom':
      return `Every ${clock(config.settings.everySec)}, ${plural(config.settings.rounds, 'round')}`
    case 'amrap':
      return `${clock(config.settings.capSec)} on the clock`
    case 'forTime':
      return config.settings.hasCap ? `Counts up to a ${clock(config.settings.capSec)} cap` : 'Counts up, no cap'
    case 'rest':
      return `${clock(config.settings.restSec)} rest`
  }
}

/** The preset last loaded, unless the setup has been changed since. */
export function presetInUse(presets: Preset[], lastId: string | null, settings: WorkoutSettings): Preset | null {
  const preset = presets.find((p) => p.id === lastId)
  const unchanged = preset && JSON.stringify(applyConfig(settings, preset.config)) === JSON.stringify(settings)
  return unchanged ? preset : null
}

export function suggestName(config: ModeConfig): string {
  const label = MODE_LABEL[config.mode]
  switch (config.mode) {
    case 'intervals':
    case 'tabata':
    case 'boxing':
      return `${label} ${clock(config.settings.workSec)}/${clock(config.settings.restSec)} × ${config.settings.rounds}`
    case 'emom':
      return `${label} ${clock(config.settings.everySec)} × ${config.settings.rounds}`
    case 'amrap':
      return `${label} ${clock(config.settings.capSec)}`
    case 'forTime':
      return config.settings.hasCap ? `${label} ${clock(config.settings.capSec)}` : label
    case 'rest':
      return `${label} ${clock(config.settings.restSec)}`
  }
}

function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').slice(0, MAX_NAME_LENGTH)
}

function clock(sec: number): string {
  return formatDigits(sec, 'm:ss')
}

function plural(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? '' : 's'}`
}
