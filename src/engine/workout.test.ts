import { describe, expect, it } from 'vitest'
import { OPEN_ENDED_MS } from './timer.ts'
import {
  applyConfig,
  buildPhases,
  CAP_RANGE,
  currentConfig,
  DEFAULT_SETTINGS,
  QUICK_PICKS,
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
  intervals: { workSec: 30, restSec: 15, rounds: 3, skipFinalRest: false, ...over },
})
const plan = (s: WorkoutSettings, prepSec = 0) =>
  buildPhases(s, prepSec).map((p) => `${p.kind} ${p.durationMs / 1000}`)

describe('buildPhases', () => {
  it('intervals: drops only the final rest when asked', () => {
    expect(plan(intervals({}))).toEqual(['work 30', 'rest 15', 'work 30', 'rest 15', 'work 30', 'rest 15'])
    expect(plan(intervals({ skipFinalRest: true }))).toEqual(['work 30', 'rest 15', 'work 30', 'rest 15', 'work 30'])
  })

  it('intervals: leaves rest out entirely when it is zero', () => {
    expect(plan(intervals({ restSec: 0 }))).toEqual(['work 30', 'work 30', 'work 30'])
  })

  it('tabata: the classic is 4 minutes', () => {
    expect(totalSeconds(buildPhases({ ...DEFAULT_SETTINGS, mode: 'tabata' }))).toBe(240)
  })

  it('emom: back to back rounds with no rest', () => {
    const phases = buildPhases({ ...DEFAULT_SETTINGS, mode: 'emom', emom: { everySec: 120, rounds: 3 } })
    expect(phases).toEqual([1, 2, 3].map((round) => ({ kind: 'work', durationMs: 120_000, round })))
  })

  it('amrap: one block of work', () => {
    expect(plan({ ...DEFAULT_SETTINGS, mode: 'amrap', amrap: { capSec: 720 } })).toEqual(['work 720'])
  })

  it('for time: runs to the cap, or on and on without one', () => {
    const forTime = { hasCap: true, capSec: 900, countRounds: false }
    expect(plan({ ...DEFAULT_SETTINGS, mode: 'forTime', forTime })).toEqual(['work 900'])
    const open = buildPhases({ ...DEFAULT_SETTINGS, mode: 'forTime', forTime: { ...forTime, hasCap: false } })
    expect(open).toEqual([{ kind: 'work', durationMs: OPEN_ENDED_MS, round: 1 }])
  })

  it('boxing: 3 rounds of 3:00 with 1:00 between, and no rest after the last bell', () => {
    expect(plan({ ...DEFAULT_SETTINGS, mode: 'boxing' })).toEqual(['work 180', 'rest 60', 'work 180', 'rest 60', 'work 180'])
  })

  it('adds the get-ready countdown to every mode but the rest timer, outside the total', () => {
    const phases = buildPhases(intervals({}), 5)
    expect(phases[0]).toEqual({ kind: 'prep', durationMs: 5_000, round: 0 })
    expect(totalSeconds(phases)).toBe(135)
    expect(plan({ ...DEFAULT_SETTINGS, mode: 'rest' }, 10)).toEqual(['rest 90'])
  })
})

describe('configs', () => {
  it('applying one changes only that mode', () => {
    const before = intervals({ workSec: 55 })
    const after = applyConfig(before, { mode: 'emom', settings: { everySec: 90, rounds: 7 } })
    expect(after).toEqual({ ...before, mode: 'emom', emom: { everySec: 90, rounds: 7 } })
    expect(currentConfig(after)).toEqual({ mode: 'emom', settings: { everySec: 90, rounds: 7 } })
  })

  it('quick picks match the default workouts', () => {
    const totals = QUICK_PICKS.map(({ config }) => totalSeconds(buildPhases(applyConfig(DEFAULT_SETTINGS, config))))
    expect(totals).toEqual([240, 580, 90])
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
    expect(stepValue(CAP_RANGE, 750, 1)).toBe(780)
  })
})
