import { describe, expect, it } from 'vitest'
import { runDisplay } from '../components/runDisplay.ts'
import { parseSession } from '../lib/storage.ts'
import {
  countRound,
  finishTimer,
  pauseTimer,
  resumeTimer,
  startTimer,
  syncTimer,
  undoFinish,
  viewTimer,
  type TimerState,
} from './timer.ts'
import { buildPhases, DEFAULT_SETTINGS, MODES, type Mode, type WorkoutSettings } from './workout.ts'

const T0 = 1_800_000_000_000
const SEC = 1000
const MIN = 60 * SEC

const start = (mode: Mode, over: Partial<WorkoutSettings> = {}, prepSec = 0) =>
  startTimer(buildPhases({ ...DEFAULT_SETTINGS, ...over, mode }, prepSec), T0)
const show = (mode: Mode, state: TimerState, now: number) => runDisplay(mode, viewTimer(state, now))

describe('every mode', () => {
  const cases = MODES.map((m) => m.value)

  it.each(cases)('%s: ticking late gives exactly the same result as one long sleep', (mode) => {
    const forTime = { hasCap: true, capSec: 600, countRounds: true }
    let ticked = start(mode, { forTime }, 10)
    for (let t = 0; t <= 95 * SEC; t += 733) ticked = syncTimer(ticked, T0 + t)
    const slept = start(mode, { forTime }, 10)
    const now = T0 + 95 * SEC
    expect(viewTimer(ticked, now)).toEqual(viewTimer(slept, now))
  })

  it.each(cases)('%s: pausing for hours loses nothing', (mode) => {
    const paused = pauseTimer(start(mode), T0 + 12_345)
    const later = T0 + 3 * 60 * MIN
    const before = viewTimer(paused, T0 + 12_345)
    expect(viewTimer(resumeTimer(paused, later), later)).toEqual({ ...before, status: 'running' })
  })

  it.each(cases)('%s: survives a reload, count included', (mode) => {
    const timer = countRound(countRound(start(mode), 1), 1)
    const raw = JSON.parse(JSON.stringify({ mode, bell: true, countsRounds: true, timer, locked: false, savedAt: T0 }))
    const now = T0 + 33_300
    const session = parseSession(raw, now)!
    expect(session).toMatchObject({ mode, bell: true, countsRounds: true })
    expect(viewTimer(session.timer, now)).toEqual(viewTimer(timer, now))
    expect(session.timer.count).toBe(2)
  })
})

describe('EMOM', () => {
  const emom = { everySec: 60, rounds: 10 }

  it('starts every round exactly on the minute, however late the change is noticed', () => {
    let state = start('emom', { emom })
    for (let round = 2; round <= 10; round++) {
      const top = T0 + (round - 1) * MIN
      expect(viewTimer(state, top - 1).round).toBe(round - 1)
      state = syncTimer(state, top + 480)
      expect(viewTimer(state, top + 480)).toMatchObject({ round, remainingMs: MIN - 480 })
    }
    expect(syncTimer(state, T0 + 11 * MIN)).toMatchObject({ status: 'done', finishedAt: T0 + 10 * MIN })
  })

  it('previews the next round rather than more work', () => {
    const state = start('emom', { emom })
    expect(show('emom', state, T0 + 65 * SEC)).toMatchObject({
      title: 'Round 2 / 10',
      digits: '0:55',
      footnote: 'Next: Round 3',
    })
    expect(show('emom', state, T0 + 9.5 * MIN).footnote).toBe('Next: Finish')
  })
})

describe('AMRAP', () => {
  const amrap = { capSec: 720 }

  it('counts rounds up and back down, never below zero, without touching the clock', () => {
    let state = start('amrap', { amrap })
    expect(countRound(state, -1)).toBe(state)
    for (let i = 0; i < 5; i++) state = countRound(state, 1)
    state = countRound(state, -1)
    expect(viewTimer(state, T0 + MIN)).toMatchObject({ count: 4, remainingMs: 11 * MIN })
  })

  it('shows the total on the done screen, and still counts one that beat the buzzer', () => {
    let state = start('amrap', { amrap })
    for (let i = 0; i < 7; i++) state = countRound(state, 1)
    const now = T0 + 12 * MIN + 300
    state = syncTimer(state, now)
    expect(show('amrap', state, now)).toMatchObject({ heading: 'Done', digits: '7', footnote: 'rounds completed in 12:00' })
    expect(show('amrap', countRound(state, 1), now).digits).toBe('8')
  })

  it('a mistaken Finish can be undone until the cap, and never runs past it', () => {
    const finished = finishTimer(countRound(start('amrap', { amrap }), 1), T0 + 5 * MIN)
    expect(show('amrap', finished, T0 + 6 * MIN)).toMatchObject({ digits: '1', footnote: 'round completed in 5:00' })
    expect(viewTimer(finished, T0 + 12 * MIN - 1).canUndoFinish).toBe(true)
    expect(viewTimer(undoFinish(finished, T0 + 6 * MIN), T0 + 6 * MIN)).toMatchObject({ status: 'running', remainingMs: 6 * MIN })
    // From the cap on there is no clock left to go back to, and the result stays as it was.
    for (const now of [T0 + 12 * MIN, T0 + 3 * 60 * MIN]) {
      expect(viewTimer(finished, now).canUndoFinish).toBe(false)
      expect(undoFinish(finished, now)).toBe(finished)
    }
  })
})

describe('For Time', () => {
  const open = { hasCap: false, capSec: 1200, countRounds: false }
  const capped = { ...open, hasCap: true }

  it('counts up from zero', () => {
    const state = start('forTime', { forTime: open })
    const digits = (ms: number) => show('forTime', state, T0 + ms).digits
    expect([0, 999, 2000, 59_999, 60_000, 754_000].map(digits)).toEqual(['0:00', '0:00', '0:02', '0:59', '1:00', '12:34'])
    expect(digits(100 * MIN)).toBe('100:00')
    expect(viewTimer(state, T0 + MIN).fraction).toBe(1)
  })

  it('starts counting only after the get-ready countdown', () => {
    const state = start('forTime', { forTime: open }, 10)
    expect(show('forTime', state, T0 + 4 * SEC)).toMatchObject({ heading: 'Get ready', digits: '06', footnote: 'Next: Work' })
    expect(show('forTime', state, T0 + 15 * SEC).digits).toBe('0:05')
  })

  it('Finish stops the clock and keeps the time', () => {
    const at = T0 + 8 * MIN + 42_600
    const state = finishTimer(start('forTime', { forTime: open }), at)
    expect(state).toMatchObject({ status: 'done', finishedAt: at })
    expect(show('forTime', state, at + 30 * MIN)).toMatchObject({ heading: 'Finished', digits: '8:42' })
  })

  it('stops by itself at the cap', () => {
    const state = start('forTime', { forTime: capped })
    expect(show('forTime', state, T0 + 5 * MIN)).toMatchObject({ digits: '5:00', footnote: 'Time cap 20:00' })
    const now = T0 + 45 * MIN
    expect(syncTimer(state, now).finishedAt).toBe(T0 + 20 * MIN)
    expect(show('forTime', state, now)).toMatchObject({ heading: 'Time cap', digits: '20:00' })
    expect(viewTimer(state, now).canUndoFinish).toBe(false)
  })

  it('Finish counts paused time as paused', () => {
    const paused = pauseTimer(start('forTime', { forTime: open }), T0 + 90 * SEC)
    expect(show('forTime', finishTimer(paused, T0 + 60 * MIN), T0 + 61 * MIN).digits).toBe('1:30')
  })

  it('a mistaken Finish can be undone as if the clock never stopped', () => {
    const finished = finishTimer(start('forTime', { forTime: open }), T0 + 60 * SEC)
    const back = undoFinish(finished, T0 + 65 * SEC)
    expect(viewTimer(back, T0 + 70 * SEC)).toMatchObject({ status: 'running', elapsedSeconds: 70 })
    const paused = pauseTimer(start('forTime', { forTime: open }), T0 + 30 * SEC)
    expect(viewTimer(undoFinish(finishTimer(paused, T0 + MIN), T0 + 2 * MIN), T0 + 9 * MIN)).toMatchObject({
      status: 'paused',
      elapsedSeconds: 30,
    })
  })

  it('a finished time survives a reload', () => {
    const timer = finishTimer(start('forTime', { forTime: open }), T0 + 100 * SEC)
    const raw = JSON.parse(JSON.stringify({ mode: 'forTime', timer, locked: false, savedAt: T0 }))
    expect(show('forTime', parseSession(raw, T0 + 10 * MIN)!.timer, T0 + 10 * MIN).digits).toBe('1:40')
  })
})

describe('Boxing', () => {
  it('runs three rounds and ends on the bell, not on a rest', () => {
    const state = start('boxing')
    expect(show('boxing', state, T0 + 3 * MIN + SEC)).toMatchObject({
      title: 'Round 1 / 3',
      heading: 'Rest',
      footnote: 'Next: Work 3:00',
    })
    expect(syncTimer(state, T0 + 20 * MIN).finishedAt).toBe(T0 + 11 * MIN)
    expect(show('boxing', state, T0 + 20 * MIN)).toMatchObject({ title: '3 rounds', heading: 'Done' })
  })
})
