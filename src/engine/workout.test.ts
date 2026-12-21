import { describe, expect, it } from 'vitest'
import {
  buildPhases,
  DEFAULT_SETTINGS,
  PRESETS,
  REST_TIMER_RANGE,
  ROUNDS_RANGE,
  stepValue,
  totalSeconds,
  WORK_RANGE,
  type WorkoutSettings,
} from './workout.ts'

const intervals = (over: Partial<WorkoutSettings['intervals']>): WorkoutSettings => ({
  ...DEFAULT_SETTINGS,
  mode: 'intervals',
  intervals: { workSec: 30, restSec: 15, rounds: 3, skipFinalRest: false, prep: false, ...over },
})
const kinds = (s: WorkoutSettings) => buildPhases(s).map((p) => p.kind).join(' ')

describe('buildPhases', () => {
  it('drops only the final rest when asked', () => {
    expect(kinds(intervals({}))).toBe('work rest work rest work rest')
    expect(kinds(intervals({ skipFinalRest: true }))).toBe('work rest work rest work')
  })

  it('leaves rest out entirely when it is zero', () => {
    expect(kinds(intervals({ restSec: 0 }))).toBe('work work work')
  })

  it('adds a 10 second prep only when it is on, outside the total', () => {
    const phases = buildPhases(intervals({ prep: true }))
    expect(phases[0]).toEqual({ kind: 'prep', durationMs: 10_000, round: 0 })
    expect(totalSeconds(phases)).toBe(135)
  })

  it('applies presets', () => {
    const [tabata, hiit, rest] = PRESETS.map((p) => buildPhases(p.apply(DEFAULT_SETTINGS)))
    expect(totalSeconds(tabata!)).toBe(240)
    expect(totalSeconds(hiit!)).toBe(580)
    expect(rest).toEqual([{ kind: 'rest', durationMs: 90_000, round: 1 }])
  })
})

describe('stepValue', () => {
  it('snaps to the step and stays in range', () => {
    expect(stepValue(WORK_RANGE, 47, 1)).toBe(50)
    expect(stepValue(WORK_RANGE, 47, -1)).toBe(45)
    expect(stepValue(WORK_RANGE, 5, -1)).toBe(5)
    expect(stepValue(REST_TIMER_RANGE, 90, 1)).toBe(105)
    expect(stepValue(REST_TIMER_RANGE, 15, -1)).toBe(5)
    expect(stepValue(ROUNDS_RANGE, 99, 1)).toBe(99)
  })
})
