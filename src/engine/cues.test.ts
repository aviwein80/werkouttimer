import { describe, expect, it } from 'vitest'
import { entryCue, upcomingCues } from './cues.ts'
import { pauseTimer, startTimer, syncTimer } from './timer.ts'
import { buildPhases, DEFAULT_SETTINGS, TABATA } from './workout.ts'

const T0 = 1_800_000_000_000
const phases = (rounds: number, prep = false) =>
  buildPhases({ ...DEFAULT_SETTINGS, mode: 'tabata', tabata: { ...TABATA, rounds, prep } })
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
    const state = startTimer(phases(1, true), T0)
    expect(entryCue(state)).toBe('prep')
    expect(entryCue(syncTimer(state, T0 + 10_000))).toBe('work')
    expect(entryCue(syncTimer(state, T0 + 30_000))).toBe('rest')
    expect(entryCue(syncTimer(state, T0 + 40_000))).toBe('complete')
  })
})
