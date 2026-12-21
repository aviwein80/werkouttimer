import { OPEN_ENDED_MS, type Phase } from './timer.ts'

export interface IntervalSettings {
  workSec: number
  restSec: number
  rounds: number
  skipFinalRest: boolean
}

export interface EmomSettings {
  everySec: number
  rounds: number
}

export interface AmrapSettings {
  capSec: number
}

export interface ForTimeSettings {
  hasCap: boolean
  capSec: number
  countRounds: boolean
}

export interface BoxingSettings {
  workSec: number
  restSec: number
  rounds: number
  /** Ring the boxing bell whatever sound pack is chosen (mute still mutes). */
  bell: boolean
}

export interface RestSettings {
  restSec: number
}

/** Settings of every mode, by mode name. */
export interface ModeSettings {
  intervals: IntervalSettings
  tabata: IntervalSettings
  rest: RestSettings
  emom: EmomSettings
  amrap: AmrapSettings
  forTime: ForTimeSettings
  boxing: BoxingSettings
}

export type Mode = keyof ModeSettings

/** What the setup screen edits: the chosen mode, plus the last-used settings of all of them. */
export interface WorkoutSettings extends ModeSettings {
  mode: Mode
}

export interface Range {
  min: number
  max: number
  step: number
}

export const MODES: { value: Mode; label: string }[] = [
  { value: 'intervals', label: 'Intervals' },
  { value: 'tabata', label: 'Tabata' },
  { value: 'rest', label: 'Rest' },
  { value: 'emom', label: 'EMOM' },
  { value: 'amrap', label: 'AMRAP' },
  { value: 'forTime', label: 'For Time' },
  { value: 'boxing', label: 'Boxing' },
]

export const MODE_LABEL = Object.fromEntries(MODES.map((m) => [m.value, m.label])) as Record<Mode, string>

export const WORK_RANGE: Range = { min: 5, max: 3600, step: 5 }
export const REST_RANGE: Range = { min: 0, max: 3600, step: 5 }
export const ROUNDS_RANGE: Range = { min: 1, max: 99, step: 1 }
export const REST_TIMER_RANGE: Range = { min: 5, max: 3600, step: 15 }
export const EVERY_RANGE: Range = { min: 10, max: 3600, step: 15 }
export const CAP_RANGE: Range = { min: 60, max: 99 * 60, step: 60 }
export const BOXING_WORK_RANGE: Range = { min: 15, max: 600, step: 15 }
export const BOXING_REST_RANGE: Range = { min: 0, max: 600, step: 15 }
export const BOXING_ROUNDS_RANGE: Range = { min: 1, max: 12, step: 1 }

export const REST_CHOICES_SEC = [60, 90, 120, 180]
export const EVERY_CHOICES_SEC = [60, 90, 120, 180]
export const CAP_CHOICES_SEC = [300, 600, 900, 1200]
export const PREP_CHOICES_SEC = [0, 3, 5, 10]

export const TABATA: IntervalSettings = { workSec: 20, restSec: 10, rounds: 8, skipFinalRest: false }
export const HIIT: IntervalSettings = { workSec: 40, restSec: 20, rounds: 10, skipFinalRest: true }

export const DEFAULT_SETTINGS: WorkoutSettings = {
  mode: 'intervals',
  intervals: HIIT,
  tabata: TABATA,
  rest: { restSec: 90 },
  emom: { everySec: 60, rounds: 10 },
  amrap: { capSec: 720 },
  forTime: { hasCap: false, capSec: 1200, countRounds: false },
  boxing: { workSec: 180, restSec: 60, rounds: 3, bell: true },
}

/** One mode with its settings: what a preset stores. */
export type ModeConfig = { [M in Mode]: { mode: M; settings: ModeSettings[M] } }[Mode]

export function currentConfig(settings: WorkoutSettings): ModeConfig {
  return { mode: settings.mode, settings: settings[settings.mode] } as ModeConfig
}

/** Switch to a config, leaving every other mode's settings alone. */
export function applyConfig(settings: WorkoutSettings, config: ModeConfig): WorkoutSettings {
  return { ...settings, mode: config.mode, [config.mode]: config.settings }
}

/** The one-tap chips on the setup screen. */
export const QUICK_PICKS: { label: string; config: ModeConfig }[] = [
  { label: 'Tabata 20/10', config: { mode: 'tabata', settings: TABATA } },
  { label: 'HIIT 40/20', config: { mode: 'intervals', settings: HIIT } },
  { label: 'Rest 90s', config: { mode: 'rest', settings: { restSec: 90 } } },
]

/** Turn settings into the list of phases to run. A rest timer starts at once, with no prep. */
export function buildPhases(settings: WorkoutSettings, prepSec = 0): Phase[] {
  const { mode } = settings
  const phases: Phase[] = []
  if (prepSec > 0 && mode !== 'rest') phases.push({ kind: 'prep', durationMs: prepSec * 1000, round: 0 })

  const rounds = (workSec: number, restSec: number, count: number, skipFinalRest: boolean) => {
    for (let round = 1; round <= count; round++) {
      phases.push({ kind: 'work', durationMs: workSec * 1000, round })
      if (restSec > 0 && !(round === count && skipFinalRest)) {
        phases.push({ kind: 'rest', durationMs: restSec * 1000, round })
      }
    }
  }

  switch (mode) {
    case 'intervals':
    case 'tabata': {
      const s = settings[mode]
      rounds(s.workSec, s.restSec, s.rounds, s.skipFinalRest)
      break
    }
    case 'boxing':
      rounds(settings.boxing.workSec, settings.boxing.restSec, settings.boxing.rounds, true)
      break
    case 'emom':
      rounds(settings.emom.everySec, 0, settings.emom.rounds, true)
      break
    case 'amrap':
      rounds(settings.amrap.capSec, 0, 1, true)
      break
    case 'forTime': {
      const { hasCap, capSec } = settings.forTime
      phases.push({ kind: 'work', durationMs: hasCap ? capSec * 1000 : OPEN_ENDED_MS, round: 1 })
      break
    }
    case 'rest':
      phases.push({ kind: 'rest', durationMs: settings.rest.restSec * 1000, round: 1 })
  }
  return phases
}

/** Workout length in seconds, not counting the get-ready countdown. */
export function totalSeconds(phases: Phase[]): number {
  return phases.reduce((sum, p) => (p.kind === 'prep' ? sum : sum + p.durationMs / 1000), 0)
}

export function clampTo(range: Range, value: number): number {
  return Math.min(range.max, Math.max(range.min, Math.round(value)))
}

/** Next stop up or down, landing on multiples of the step (47 goes to 50, then 55). */
export function stepValue(range: Range, value: number, direction: 1 | -1): number {
  const units = value / range.step
  const next = direction === 1 ? Math.floor(units) + 1 : Math.ceil(units) - 1
  return clampTo(range, next * range.step)
}
