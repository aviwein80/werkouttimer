import { describe, expect, it } from 'vitest'
import { entryResult, entryTitle, historyEntry, MAX_HISTORY, putEntry, removeEntry, type HistoryEntry, type Run } from './history.ts'
import {
  adjustPhase,
  completedRounds,
  countRound,
  finishTimer,
  pauseTimer,
  resumeTimer,
  skipPhase,
  startTimer,
  syncTimer,
  totalElapsedMs,
  undoFinish,
  type TimerState,
} from './timer.ts'
import { applyConfig, buildPhases, currentConfig, DEFAULT_SETTINGS, MODES, type Mode, type ModeSettings } from './workout.ts'

const T0 = 1_800_000_000_000
const SEC = 1000
const MIN = 60 * SEC

function begin<M extends Mode>(mode: M, over: Partial<ModeSettings[M]> = {}, prepSec = 0) {
  const settings = { ...DEFAULT_SETTINGS, mode, [mode]: { ...DEFAULT_SETTINGS[mode], ...over } }
  const config = currentConfig(settings)
  const countsRounds = mode === 'amrap' || (config.mode === 'forTime' && config.settings.countRounds)
  const run: Run = { startedAt: T0, config, presetName: null, countsRounds }
  return { run, timer: startTimer(buildPhases(applyConfig(DEFAULT_SETTINGS, config), prepSec), T0) }
}

describe('total time', () => {
  it('leaves out the get-ready countdown and pauses', () => {
    const { timer } = begin('tabata', {}, 10)
    expect(totalElapsedMs(timer, T0 + 7 * SEC)).toBe(0)
    const paused = pauseTimer(timer, T0 + 45 * SEC)
    expect(totalElapsedMs(paused, T0 + 2 * 60 * MIN)).toBe(35 * SEC)
    const resumed = resumeTimer(paused, T0 + 60 * MIN)
    expect(totalElapsedMs(resumed, T0 + 60 * MIN + 5 * SEC)).toBe(40 * SEC)
  })

  it('is the same after one long sleep as after thousands of ticks', () => {
    const { timer } = begin('tabata', {}, 10)
    let ticked = timer
    for (let t = 0; t <= 100 * SEC; t += 733) ticked = syncTimer(ticked, T0 + t)
    expect(totalElapsedMs(ticked, T0 + 100 * SEC)).toBe(90 * SEC)
    expect(totalElapsedMs(timer, T0 + 100 * SEC)).toBe(90 * SEC)
    expect(totalElapsedMs(timer, T0 + 60 * MIN)).toBe(4 * MIN)
  })

  it('counts only the part of a skipped phase that was used', () => {
    let { timer } = begin('tabata')
    timer = skipPhase(timer, T0 + 5 * SEC) // work, 5 of 20
    timer = skipPhase(timer, T0 + 8 * SEC) // rest, 3 of 10
    expect(totalElapsedMs(timer, T0 + 18 * SEC)).toBe(18 * SEC)
    expect(completedRounds(timer)).toBe(0)
  })

  it('follows time added to or taken off a rest', () => {
    const { timer } = begin('rest')
    const longer = adjustPhase(timer, 15 * SEC, T0 + 10 * SEC)
    expect(totalElapsedMs(longer, T0 + 60 * MIN)).toBe(105 * SEC)
    expect(totalElapsedMs(adjustPhase(timer, -15 * SEC, T0 + 80 * SEC), T0 + 60 * MIN)).toBe(80 * SEC)
  })
})

describe('what gets saved', () => {
  it.each(MODES.map((m) => m.value))('%s: a finished workout, seen however late', (mode) => {
    const { run, timer } = begin(mode, mode === 'forTime' ? { hasCap: true } : {}, 10)
    const later = T0 + 5 * 60 * MIN
    const entry = historyEntry(run, syncTimer(timer, later), later)!
    const total = timer.phases.reduce((sum, p) => (p.kind === 'prep' ? sum : sum + p.durationMs), 0)
    expect(entry).toMatchObject({ startedAt: T0, config: { mode }, endedEarly: false, elapsedSec: total / 1000 })
  })

  it('counts rounds the way each mode does', () => {
    const rounds = (mode: Mode, over = {}, change = (t: TimerState) => t) => {
      const { run, timer } = begin(mode, over)
      return historyEntry(run, syncTimer(change(timer), T0 + 24 * 60 * MIN), T0 + 24 * 60 * MIN)!.rounds
    }
    expect(rounds('tabata')).toBe(8)
    expect(rounds('intervals', { restSec: 0, rounds: 4 })).toBe(4)
    expect(rounds('emom')).toBe(10)
    expect(rounds('boxing')).toBe(3)
    expect(rounds('amrap', {}, (t) => countRound(countRound(t, 1), 1))).toBe(2)
    expect(rounds('forTime', { countRounds: true }, (t) => countRound(t, 1))).toBe(1)
    expect(rounds('forTime')).toBeNull()
    expect(rounds('rest')).toBeNull()
  })

  it('a workout left early is kept from 30 seconds on', () => {
    const { run, timer } = begin('tabata', {}, 10)
    expect(historyEntry(run, timer, T0 + 39_999)).toBeNull()
    expect(historyEntry(run, timer, T0 + 40 * SEC)).toMatchObject({ endedEarly: true, elapsedSec: 30, rounds: 1 })
    const paused = pauseTimer(timer, T0 + 20 * SEC)
    expect(historyEntry(run, paused, T0 + 60 * MIN)).toBeNull()
  })

  it('stopping an AMRAP before its cap, or skipping out of a rest, is ending early', () => {
    const amrap = begin('amrap')
    expect(historyEntry(amrap.run, finishTimer(countRound(amrap.timer, 1), T0 + 5 * MIN), T0 + 9 * MIN)).toMatchObject({
      endedEarly: true,
      elapsedSec: 300,
      rounds: 1,
    })
    const rest = begin('rest')
    expect(historyEntry(rest.run, skipPhase(rest.timer, T0 + 5 * SEC), T0 + 5 * SEC)).toBeNull()
    expect(historyEntry(rest.run, skipPhase(rest.timer, T0 + 50 * SEC), T0 + 50 * SEC)).toMatchObject({ endedEarly: true, elapsedSec: 50 })
  })

  it('finishing a For Time, or leaving during the final rest, is completing it', () => {
    const forTime = begin('forTime')
    expect(historyEntry(forTime.run, finishTimer(forTime.timer, T0 + 20 * SEC), T0 + MIN)).toMatchObject({ endedEarly: false, elapsedSec: 20 })
    const tabata = begin('tabata')
    const now = T0 + 3 * MIN + 53 * SEC
    expect(historyEntry(tabata.run, syncTimer(tabata.timer, now), now)).toMatchObject({ endedEarly: false, rounds: 8, elapsedSec: 233 })
    expect(historyEntry(tabata.run, skipPhase(tabata.timer, now), now)).toMatchObject({ endedEarly: false, rounds: 8, elapsedSec: 233 })
  })

  it('taking back a finish carries on counting as if it never happened', () => {
    const { run, timer } = begin('amrap')
    const back = undoFinish(finishTimer(timer, T0 + 2 * MIN), T0 + 3 * MIN)
    expect(historyEntry(run, syncTimer(back, T0 + 60 * MIN), T0 + 60 * MIN)).toMatchObject({ endedEarly: false, elapsedSec: 720 })
  })
})

describe('the list', () => {
  const entry = (startedAt: number, over: Partial<HistoryEntry> = {}): HistoryEntry => ({
    id: String(startedAt),
    startedAt,
    config: { mode: 'tabata', settings: DEFAULT_SETTINGS.tabata },
    presetName: null,
    elapsedSec: 240,
    rounds: 8,
    endedEarly: false,
    ...over,
  })

  it('is newest first, and saving a workout again updates it in place', () => {
    const list = putEntry(putEntry(putEntry([], entry(2)), entry(3)), entry(1))
    expect(list.map((e) => e.id)).toEqual(['3', '2', '1'])
    const updated = putEntry(list, entry(2, { rounds: 9 }))
    expect(updated.map((e) => e.rounds)).toEqual([8, 9, 8])
    expect(removeEntry(updated, '2').map((e) => e.id)).toEqual(['3', '1'])
  })

  it('drops the oldest once it is full', () => {
    let list: HistoryEntry[] = []
    for (let i = 1; i <= MAX_HISTORY + 5; i++) list = putEntry(list, entry(i))
    expect(list).toHaveLength(MAX_HISTORY)
    expect(list.at(-1)!.id).toBe('6')
  })

  it('reads clearly', () => {
    expect(entryTitle(entry(1))).toBe('Tabata')
    expect(entryTitle(entry(1, { presetName: 'Leg day' }))).toBe('Leg day')
    expect(entryResult(entry(1))).toBe('4:00, 8 rounds')
    expect(entryResult(entry(1, { endedEarly: true, rounds: 4, elapsedSec: 130 }))).toBe('2:10, 4 of 8 rounds')
    const amrap = { mode: 'amrap', settings: { capSec: 720 } } as const
    expect(entryResult(entry(1, { config: amrap, rounds: 1, elapsedSec: 720 }))).toBe('12:00, 1 round')
    expect(entryResult(entry(1, { rounds: null, elapsedSec: 90 }))).toBe('1:30')
  })
})
