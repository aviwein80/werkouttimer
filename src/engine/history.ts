import { formatClock } from '../lib/format.ts'
import { completedRounds, syncTimer, totalElapsedMs, type TimerState } from './timer.ts'
import { MODE_LABEL, type ModeConfig } from './workout.ts'

export interface HistoryEntry {
  id: string
  /** Wall-clock moment the workout was started. */
  startedAt: number
  config: ModeConfig
  /** The preset it was started from, if any. */
  presetName: string | null
  /** Time spent working and resting: no get-ready countdown, no pauses. */
  elapsedSec: number
  /** Null for modes that do not count rounds. */
  rounds: number | null
  endedEarly: boolean
}

/** What a run needs to be remembered by. */
export interface Run {
  startedAt: number
  config: ModeConfig
  presetName: string | null
  countsRounds: boolean
}

/** Plenty to look back on, and still tiny in storage. */
export const MAX_HISTORY = 200
/** Anything stopped sooner than this was a false start. */
export const MIN_EARLY_MS = 30_000

/** The history line for a workout as it stands, or null if it is not worth keeping. */
export function historyEntry(run: Run, state: TimerState, now: number): HistoryEntry | null {
  const timer = syncTimer(state, now)
  const elapsedMs = totalElapsedMs(timer, now)
  const endedEarly = !isComplete(run, timer)
  if (endedEarly && elapsedMs < MIN_EARLY_MS) return null
  return {
    id: entryId(run),
    startedAt: run.startedAt,
    config: run.config,
    presetName: run.presetName,
    elapsedSec: Math.floor(elapsedMs / 1000),
    rounds: roundsOf(run, timer),
    endedEarly,
  }
}

/** One workout is one entry, however many times it is saved. */
export function entryId(run: Pick<Run, 'startedAt'>): string {
  return String(run.startedAt)
}

/** Add an entry, or replace the earlier version of it. Newest first. */
export function putEntry(history: HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  return [entry, ...removeEntry(history, entry.id)]
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, MAX_HISTORY)
}

export function removeEntry(history: HistoryEntry[], id: string): HistoryEntry[] {
  return history.filter((e) => e.id !== id)
}

export function entryTitle(entry: HistoryEntry): string {
  return entry.presetName ?? MODE_LABEL[entry.config.mode]
}

/** One line on how it went, for example "2:10, 4 of 8 rounds". */
export function entryResult({ config, elapsedSec, rounds, endedEarly }: HistoryEntry): string {
  const time = formatClock(elapsedSec)
  if (rounds === null) return time
  const planned = 'rounds' in config.settings ? config.settings.rounds : null
  if (endedEarly && planned !== null) return `${time}, ${rounds} of ${planned} rounds`
  return `${time}, ${rounds} ${rounds === 1 ? 'round' : 'rounds'}`
}

function isComplete({ config }: Run, timer: TimerState): boolean {
  const phase = timer.phases[timer.index]!
  // Leaving during the rest after the last round still completes the workout.
  if (config.mode !== 'rest' && phase.kind === 'rest' && timer.index === timer.phases.length - 1) return true
  if (timer.status !== 'done') return false
  // Finish is how a For Time workout is meant to end.
  return config.mode === 'forTime' || (!phase.skipped && timer.pausedRemainingMs === 0)
}

function roundsOf({ config, countsRounds }: Run, timer: TimerState): number | null {
  if (countsRounds) return timer.count
  return config.mode === 'rest' || config.mode === 'forTime' ? null : completedRounds(timer)
}
