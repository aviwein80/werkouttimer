import { describe, expect, it } from 'vitest'
import {
  adjustPhase,
  pauseTimer,
  resumeTimer,
  skipPhase,
  startTimer,
  syncTimer,
  viewTimer,
  type TimerState,
} from './timer.ts'
import { buildPhases, DEFAULT_SETTINGS, TABATA, type WorkoutSettings } from './workout.ts'

const T0 = 1_800_000_000_000
const SEC = 1000
const MIN = 60 * SEC

const tabata = (over: Partial<typeof TABATA> = {}): WorkoutSettings => ({
  ...DEFAULT_SETTINGS,
  mode: 'tabata',
  tabata: { ...TABATA, prep: false, ...over },
})
const startTabata = (over: Partial<typeof TABATA> = {}) => startTimer(buildPhases(tabata(over)), T0)
const startRest = (restSec: number) =>
  startTimer(
    buildPhases({ ...DEFAULT_SETTINGS, mode: 'rest', rest: { restSec, prep: false } }),
    T0,
  )

/** What the clock should say, worked out independently of the engine (20/10 x 8). */
function expectedTabata(elapsed: number) {
  if (elapsed >= 4 * MIN) return { status: 'done', kind: 'rest', round: 8, remainingMs: 0 }
  const into = elapsed % (30 * SEC)
  const round = Math.floor(elapsed / (30 * SEC)) + 1
  return into < 20 * SEC
    ? { status: 'running', kind: 'work', round, remainingMs: 20 * SEC - into }
    : { status: 'running', kind: 'rest', round, remainingMs: 30 * SEC - into }
}

function summary(state: TimerState, now: number) {
  const v = viewTimer(state, now)
  return { status: v.status, kind: v.phase.kind, round: v.round, remainingMs: v.remainingMs }
}

describe('zero drift', () => {
  it('matches the wall clock exactly under irregular, late ticks for a whole workout', () => {
    let state = startTabata()
    // Jittery tick gaps, from a fast frame to a badly throttled background tab.
    const gaps = [16, 17, 250, 1003, 33, 4999, 1, 61, 1250, 7]
    let now = T0
    for (let i = 0; now < T0 + 4 * MIN + 5 * SEC; i++) {
      now += gaps[i % gaps.length]!
      state = syncTimer(state, now)
      expect(summary(state, now)).toEqual(expectedTabata(now - T0))
    }
    expect(state.finishedAt).toBe(T0 + 4 * MIN)
  })

  it.each([1, 19_999, 20_000, 29_999, 30_000, 95_500, 239_999, 240_000, 9_999_999])(
    'lands in the right place after one sleep of %i ms',
    (jump) => {
      expect(summary(startTabata(), T0 + jump)).toEqual(expectedTabata(jump))
    },
  )

  it('gives the same answer from one big jump as from thousands of small ticks', () => {
    let ticked = startTabata()
    for (let t = 0; t <= 130_010; t += 10) ticked = syncTimer(ticked, T0 + t)
    expect(ticked).toEqual(syncTimer(startTabata(), T0 + 130_010))
  })

  it('does not accumulate error over 99 rounds of late phase changes', () => {
    let state = startTabata({ workSec: 45, restSec: 15, rounds: 99 })
    let now = T0
    while (state.status === 'running') {
      now = state.phaseEndsAt + 730 // always notice the change late
      state = syncTimer(state, now)
    }
    expect(state.finishedAt).toBe(T0 + 99 * MIN)
  })

  it('returns the same object while nothing has changed', () => {
    const state = startTabata()
    expect(syncTimer(state, T0 + 5 * SEC)).toBe(state)
  })

  it('restarts the phase instead of getting stuck if the device clock goes backwards', () => {
    const state = syncTimer(startTabata(), T0 - 60 * MIN)
    expect(viewTimer(state, T0 - 60 * MIN).remainingMs).toBe(20 * SEC)
    expect(viewTimer(state, T0 - 60 * MIN + 20 * SEC).phase.kind).toBe('rest')
  })
})

describe('displayed seconds', () => {
  it('shows the full number at the start and never shows 0 before the phase ends', () => {
    const state = startTabata()
    expect(viewTimer(state, T0).seconds).toBe(20)
    expect(viewTimer(state, T0 + 1).seconds).toBe(20)
    expect(viewTimer(state, T0 + 1000).seconds).toBe(19)
    expect(viewTimer(state, T0 + 19_999).seconds).toBe(1)
    expect(viewTimer(state, T0 + 20_000)).toMatchObject({ seconds: 10, phase: { kind: 'rest' } })
  })

  it('reports how much of the phase is left', () => {
    expect(viewTimer(startTabata(), T0 + 5 * SEC).fraction).toBe(0.75)
  })
})

describe('pause and resume', () => {
  it('freezes the remaining time however long the pause lasts', () => {
    const paused = pauseTimer(startTabata(), T0 + 7_250)
    expect(summary(paused, T0 + 7_250).remainingMs).toBe(12_750)
    expect(summary(paused, T0 + 3 * 60 * MIN)).toEqual({
      status: 'paused',
      kind: 'work',
      round: 1,
      remainingMs: 12_750,
    })
  })

  it('resumes from exactly where it stopped', () => {
    const resumeAt = T0 + 45 * MIN
    const resumed = resumeTimer(pauseTimer(startTabata(), T0 + 7_250), resumeAt)
    expect(summary(resumed, resumeAt).remainingMs).toBe(12_750)
    expect(summary(resumed, resumeAt + 12_749).kind).toBe('work')
    expect(summary(resumed, resumeAt + 12_750)).toMatchObject({ kind: 'rest', remainingMs: 10_000 })
  })

  it('loses no time over many pause and resume cycles', () => {
    let state = startTabata()
    let now = T0
    let active = 0
    for (let i = 0; i < 50; i++) {
      now += 1_337
      active += 1_337
      state = pauseTimer(state, now)
      now += 86_111
      state = resumeTimer(state, now)
    }
    expect(summary(state, now)).toEqual(expectedTabata(active))
  })

  it('catches up first when pausing after a missed phase change', () => {
    expect(summary(pauseTimer(startTabata(), T0 + 23 * SEC), T0 + 99 * MIN)).toMatchObject({
      status: 'paused',
      kind: 'rest',
      remainingMs: 7 * SEC,
    })
  })

  it('ignores pause when done and resume when running', () => {
    const done = syncTimer(startTabata(), T0 + 5 * MIN)
    expect(pauseTimer(done, T0 + 6 * MIN)).toBe(done)
    const running = startTabata()
    expect(resumeTimer(running, T0 + 1)).toBe(running)
  })
})

describe('phase transitions', () => {
  it('runs prep, then work and rest for each round, then finishes', () => {
    let state = startTimer(buildPhases(tabata({ prep: true, rounds: 2 })), T0)
    const seen: string[] = []
    while (state.status === 'running') {
      const v = viewTimer(state, state.phaseEndsAt - 1)
      seen.push(`${v.phase.kind} ${v.round}/${v.totalRounds}`)
      state = syncTimer(state, state.phaseEndsAt)
    }
    expect(seen).toEqual(['prep 1/2', 'work 1/2', 'rest 1/2', 'work 2/2', 'rest 2/2'])
    expect(state.finishedAt).toBe(T0 + 70 * SEC)
  })

  it('previews the next phase', () => {
    const state = startTabata({ rounds: 1 })
    expect(viewTimer(state, T0).next).toMatchObject({ kind: 'rest', durationMs: 10_000 })
    expect(viewTimer(state, T0 + 25 * SEC).next).toBeNull()
  })
})

describe('skip', () => {
  it('starts the next phase at full length from the moment of the tap', () => {
    const state = skipPhase(startTabata(), T0 + 4_321)
    expect(summary(state, T0 + 4_321)).toMatchObject({ kind: 'rest', remainingMs: 10_000 })
    expect(summary(state, T0 + 14_321)).toMatchObject({ kind: 'work', round: 2 })
  })

  it('stays paused when skipping while paused', () => {
    const state = skipPhase(pauseTimer(startTabata(), T0 + 5 * SEC), T0 + 60 * MIN)
    expect(summary(state, T0 + 90 * MIN)).toMatchObject({
      status: 'paused',
      kind: 'rest',
      remainingMs: 10_000,
    })
  })

  it('finishes the workout when skipping the last phase', () => {
    let state = startTabata({ rounds: 1, skipFinalRest: true })
    state = skipPhase(state, T0 + 3 * SEC)
    expect(state).toMatchObject({ status: 'done', finishedAt: T0 + 3 * SEC })
  })

  it('does not skip twice when the phase ends just before the tap lands', () => {
    const state = skipPhase(startTabata(), T0 + 20_050)
    expect(summary(state, T0 + 20_050)).toMatchObject({ kind: 'rest', round: 1 })
  })
})

describe('adjust (rest timer -15s / +15s)', () => {
  it('moves the end time without touching elapsed time', () => {
    const now = T0 + 30 * SEC
    const longer = adjustPhase(startRest(90), 15 * SEC, now)
    expect(viewTimer(longer, now).remainingMs).toBe(75 * SEC)
    expect(viewTimer(longer, now).fraction).toBeCloseTo(75 / 105)
    const back = adjustPhase(longer, -15 * SEC, now)
    expect(viewTimer(back, now).remainingMs).toBe(60 * SEC)
  })

  it('works while paused', () => {
    const paused = adjustPhase(pauseTimer(startRest(90), T0), 15 * SEC, T0 + MIN)
    expect(viewTimer(paused, T0 + 9 * MIN)).toMatchObject({ status: 'paused', seconds: 105 })
  })

  it('finishes when more is removed than is left', () => {
    const state = adjustPhase(startRest(90), -15 * SEC, T0 + 80 * SEC)
    expect(state).toMatchObject({ status: 'done', finishedAt: T0 + 80 * SEC })
  })

  it('does not stretch past an hour', () => {
    let state = startRest(3590)
    for (let i = 0; i < 5; i++) state = adjustPhase(state, 15 * SEC, T0)
    expect(viewTimer(state, T0).seconds).toBe(3600)
  })
})
