import { describe, expect, it } from 'vitest'
import { entryCue, LONG_WORK_MS, upcomingCues, type CueOptions } from './cues.ts'
import { pauseTimer, startTimer, syncTimer } from './timer.ts'
import { buildPhases, DEFAULT_SETTINGS, TABATA, type WorkoutSettings } from './workout.ts'

const T0 = 1_800_000_000_000
const phases = (rounds: number, prepSec = 0) =>
  buildPhases({ ...DEFAULT_SETTINGS, mode: 'tabata', tabata: { ...TABATA, rounds } }, prepSec)
const offsets = (cues: { kind: string; at: number }[]) =>
  cues.map((c) => `${c.kind}@${(c.at - T0) / 1000}`)

describe('upcomingCues', () => {
  it('books 3-2-1 ticks and the right tone for every phase change', () => {
    const state = startTimer(phases(2), T0)
    expect(offsets(upcomingCues(state, T0, 120_000))).toEqual([
      'tick@17', 'tick@18', 'tick@19', 'rest@20',
      'tick@27', 'tick@28', 'tick@29', 'work@30',
      'tick@47', 'tick@48', 'tick@49', 'rest@50',
      'tick@57', 'tick@58', 'tick@59', 'complete@60',
    ])
  })

  it('never books a cue that is already in the past', () => {
    const state = startTimer(phases(1), T0)
    expect(offsets(upcomingCues(state, T0 + 18_500, 5_000))).toEqual(['tick@19', 'rest@20'])
    // Phone locked through a phase change: the missed tones are not replayed.
    expect(offsets(upcomingCues(state, T0 + 21_000, 120_000))).toEqual([
      'tick@27', 'tick@28', 'tick@29', 'complete@30',
    ])
  })

  it('is silent when paused or done', () => {
    const state = startTimer(phases(1), T0)
    expect(upcomingCues(pauseTimer(state, T0 + 1000), T0 + 1000, 120_000)).toEqual([])
    expect(upcomingCues(state, T0 + 31_000, 120_000)).toEqual([])
  })
})

describe('entryCue', () => {
  it('names the tone for the phase just entered', () => {
    const state = startTimer(phases(1, 10), T0)
    expect(entryCue(state)).toBe('prep')
    expect(entryCue(syncTimer(state, T0 + 10_000))).toBe('work')
    expect(entryCue(syncTimer(state, T0 + 30_000))).toBe('rest')
    expect(entryCue(syncTimer(state, T0 + 40_000))).toBe('complete')
  })
})

describe('optional cues', () => {
  const quiet: CueOptions = { ticks: false, halfway: false, warning: false, warningMinMs: LONG_WORK_MS }
  const cuesFor = (settings: Partial<WorkoutSettings>, options: Partial<CueOptions>) => {
    const state = startTimer(buildPhases({ ...DEFAULT_SETTINGS, ...settings }), T0)
    return offsets(upcomingCues(state, T0, 3_600_000, { ...quiet, ...options }))
  }

  it('warns 10 seconds before every boxing round ends, never before a rest ends', () => {
    expect(cuesFor({ mode: 'boxing' }, { warning: true, warningMinMs: 0 })).toEqual([
      'warning@170', 'rest@180', 'work@240',
      'warning@410', 'rest@420', 'work@480',
      'warning@650', 'complete@660',
    ])
  })

  it('leaves short intervals alone, but covers work of a minute or more', () => {
    expect(cuesFor({ mode: 'intervals' }, { warning: true }).join()).not.toContain('warning')
    expect(cuesFor({ mode: 'emom', emom: { everySec: 60, rounds: 2 } }, { warning: true })).toEqual([
      'warning@50', 'work@60', 'warning@110', 'complete@120',
    ])
  })

  it('marks the middle of each work phase', () => {
    expect(cuesFor({ mode: 'amrap', amrap: { capSec: 600 } }, { halfway: true })).toEqual([
      'halfway@300', 'complete@600',
    ])
    expect(cuesFor({ mode: 'rest' }, { halfway: true })).toEqual(['complete@90'])
  })

  it('does not stack halfway and warning on the same moment', () => {
    const boxing = { mode: 'boxing', boxing: { workSec: 20, restSec: 10, rounds: 1, bell: true } } as const
    expect(cuesFor(boxing, { halfway: true, warning: true, warningMinMs: 0 })).toEqual(['warning@10', 'complete@20'])
  })

  it('can switch the 3-2-1 off, and stays silent on an open-ended stopwatch', () => {
    expect(cuesFor({ mode: 'rest' }, {})).toEqual(['complete@90'])
    expect(cuesFor({ mode: 'forTime' }, { ticks: true, halfway: true, warning: true })).toEqual([])
  })
})
