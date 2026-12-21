import type { Phase } from './timer.ts'

export type Mode = 'intervals' | 'tabata' | 'rest'

export interface IntervalSettings {
  workSec: number
  restSec: number
  rounds: number
  skipFinalRest: boolean
  prep: boolean
}

export interface RestSettings {
  restSec: number
  prep: boolean
}

export interface WorkoutSettings {
  mode: Mode
  intervals: IntervalSettings
  tabata: IntervalSettings
  rest: RestSettings
}

export interface Range {
  min: number
  max: number
  step: number
}

export const PREP_SEC = 10

export const WORK_RANGE: Range = { min: 5, max: 3600, step: 5 }
export const REST_RANGE: Range = { min: 0, max: 3600, step: 5 }
export const ROUNDS_RANGE: Range = { min: 1, max: 99, step: 1 }
export const REST_TIMER_RANGE: Range = { min: 5, max: 3600, step: 15 }

export const REST_CHOICES_SEC = [60, 90, 120, 180]

export const TABATA: IntervalSettings = {
  workSec: 20,
  restSec: 10,
  rounds: 8,
  skipFinalRest: false,
  prep: true,
}

export const HIIT: IntervalSettings = {
  workSec: 40,
  restSec: 20,
  rounds: 10,
  skipFinalRest: true,
  prep: true,
}

export const DEFAULT_SETTINGS: WorkoutSettings = {
  mode: 'intervals',
  intervals: HIIT,
  tabata: TABATA,
  rest: { restSec: 90, prep: false },
}

export interface Preset {
  id: string
  label: string
  /** Applies the preset, leaving the user's get-ready choice alone. */
  apply: (settings: WorkoutSettings) => WorkoutSettings
}

export const PRESETS: Preset[] = [
  {
    id: 'tabata-20-10',
    label: 'Tabata 20/10',
    apply: (s) => ({ ...s, mode: 'tabata', tabata: { ...TABATA, prep: s.tabata.prep } }),
  },
  {
    id: 'hiit-40-20',
    label: 'HIIT 40/20',
    apply: (s) => ({ ...s, mode: 'intervals', intervals: { ...HIIT, prep: s.intervals.prep } }),
  },
  {
    id: 'rest-90',
    label: 'Rest 90s',
    apply: (s) => ({ ...s, mode: 'rest', rest: { restSec: 90, prep: s.rest.prep } }),
  },
]

export function buildPhases(settings: WorkoutSettings): Phase[] {
  const phases: Phase[] = []
  if (settings[settings.mode].prep) phases.push({ kind: 'prep', durationMs: PREP_SEC * 1000, round: 0 })

  if (settings.mode === 'rest') {
    phases.push({ kind: 'rest', durationMs: settings.rest.restSec * 1000, round: 1 })
    return phases
  }

  const { workSec, restSec, rounds, skipFinalRest } = settings[settings.mode]
  for (let round = 1; round <= rounds; round++) {
    phases.push({ kind: 'work', durationMs: workSec * 1000, round })
    const isFinal = round === rounds
    if (restSec > 0 && !(isFinal && skipFinalRest)) {
      phases.push({ kind: 'rest', durationMs: restSec * 1000, round })
    }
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
