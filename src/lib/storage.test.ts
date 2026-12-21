import { describe, expect, it } from 'vitest'
import { pauseTimer, startTimer, syncTimer, viewTimer } from '../engine/timer.ts'
import { buildPhases, DEFAULT_SETTINGS, TABATA } from '../engine/workout.ts'
import { DEFAULT_PREFERENCES, isStale, parseHistory, parsePreferences, parseSession, parseSettings } from './storage.ts'

const T0 = 1_800_000_000_000
const timer = startTimer(
  buildPhases({ ...DEFAULT_SETTINGS, mode: 'tabata', tabata: TABATA }),
  T0,
)
/** Same trip the data takes through localStorage. */
const stored = (value: unknown) => JSON.parse(JSON.stringify(value)) as unknown

describe('reload recovery', () => {
  it('picks a running workout back up at the right second', () => {
    const raw = stored({ timer, locked: true, savedAt: T0 })
    const session = parseSession(raw, T0 + 47_300)!
    expect(session.locked).toBe(true)
    expect(viewTimer(session.timer, T0 + 47_300)).toMatchObject({
      status: 'running',
      phase: { kind: 'work', round: 2 },
      remainingMs: 2_700,
    })
    // Identical to an app that was never closed.
    expect(session.timer).toEqual(syncTimer(timer, T0 + 47_300))
  })

  it('keeps a paused workout paused at the same time', () => {
    const raw = stored({ timer: pauseTimer(timer, T0 + 5_500), locked: false, savedAt: T0 + 5_500 })
    const session = parseSession(raw, T0 + 3_600_000)!
    expect(viewTimer(session.timer, T0 + 3_600_000)).toMatchObject({
      status: 'paused',
      remainingMs: 14_500,
    })
  })

  it('shows a workout that finished while away, then forgets it', () => {
    const raw = stored({ timer, locked: true, savedAt: T0 })
    const soon = parseSession(raw, T0 + 10 * 60_000)!
    expect(soon.timer).toMatchObject({ status: 'done', finishedAt: T0 + 240_000 })
    expect(soon.locked).toBe(false)
    expect(isStale(soon, T0 + 10 * 60_000)).toBe(false)
    expect(isStale(parseSession(raw, T0 + 24 * 3_600_000)!, T0 + 24 * 3_600_000)).toBe(true)
  })

  it('still reads a workout saved by the first version of the app', () => {
    const { count: _, ...old } = timer
    const session = parseSession(stored({ timer: old, locked: false, savedAt: T0 }), T0 + 1000)!
    expect(session).toMatchObject({ mode: 'intervals', countsRounds: false, timer: { count: 0 } })
    // Enough to restart it and to log it.
    expect(session).toMatchObject({ config: { mode: 'intervals' }, presetName: null, startedAt: T0 })
  })

  it('remembers what is being run, for Restart and the history', () => {
    const config = { mode: 'tabata', settings: { ...TABATA, rounds: 6 } }
    const raw = stored({ mode: 'tabata', config, presetName: 'Mine', startedAt: T0 - 5, timer, locked: false, savedAt: T0 })
    expect(parseSession(raw, T0 + 1000)).toMatchObject({ config, presetName: 'Mine', startedAt: T0 - 5 })
  })

  it.each([
    null,
    'nonsense',
    {},
    { timer: {} },
    { timer: { ...timer, index: 99 } },
    { timer: { ...timer, phases: [] } },
    { timer: { ...timer, phaseEndsAt: null } },
  ])('ignores damaged data: %j', (raw) => {
    expect(parseSession(raw, T0)).toBeNull()
  })
})

describe('parseSettings', () => {
  it('round-trips saved settings', () => {
    const settings = { ...DEFAULT_SETTINGS, mode: 'rest' as const, rest: { restSec: 120 } }
    expect(parseSettings(stored(settings))).toEqual(settings)
  })

  it('repairs missing and out-of-range values', () => {
    const settings = parseSettings({ mode: 'tabata', tabata: { workSec: 99_999, rounds: 'x' } })
    expect(settings.tabata).toEqual({ ...TABATA, workSec: 3600 })
    expect(settings.intervals).toEqual(DEFAULT_SETTINGS.intervals)
  })
})

describe('parseHistory', () => {
  const entry = {
    id: '1',
    startedAt: T0,
    config: { mode: 'tabata', settings: TABATA },
    presetName: 'Mine',
    elapsedSec: 240,
    rounds: 8,
    endedEarly: false,
  }

  it('round-trips, and starts out empty', () => {
    expect(parseHistory(stored([entry]))).toEqual([entry])
    expect(parseHistory(null)).toEqual([])
  })

  it('drops damaged entries without losing the rest', () => {
    const bad = [null, 'x', { ...entry, id: 1 }, { ...entry, startedAt: 'then' }, { ...entry, config: { mode: 'yoga' } }]
    expect(parseHistory([...bad, entry])).toEqual([entry])
  })
})

describe('parsePreferences', () => {
  it('round-trips, and falls back to defaults for anything unknown', () => {
    const mine = { sound: 'chime', volume: 35, ticks: false, halfway: true, warning: false, loud: true, prepSec: 3, flash: false }
    expect(parsePreferences(stored(mine))).toEqual(mine)
    expect(parsePreferences({ sound: 'airhorn', volume: 'loud', prepSec: 7 })).toEqual(DEFAULT_PREFERENCES)
    expect(parsePreferences(null)).toEqual(DEFAULT_PREFERENCES)
  })
})
