/**
 * Drift-free timer engine.
 *
 * Pure functions over a plain, JSON-safe state object. The current time is always
 * passed in as `now` (a Date.now() value). Nothing in here counts ticks: a running
 * phase is described only by the wall-clock moment it ends, so remaining time is
 * right however long the app was asleep, throttled or closed.
 */

export type PhaseKind = 'prep' | 'work' | 'rest'

export interface Phase {
  kind: PhaseKind
  durationMs: number
  /** 1-based round this phase belongs to. 0 for prep. */
  round: number
  /** Cut short with Skip. `durationMs` is then the time actually spent in it. */
  skipped?: true
}

export type TimerStatus = 'running' | 'paused' | 'done'

export interface TimerState {
  status: TimerStatus
  phases: Phase[]
  index: number
  /** Wall-clock end of the current phase. Only meaningful while running. */
  phaseEndsAt: number
  /** Time left in the current phase while paused, or when the workout was finished early. */
  pausedRemainingMs: number
  /** Wall-clock moment the workout finished, or null. */
  finishedAt: number | null
  /** Rounds the user has tapped in, for modes with a round counter. */
  count: number
}

export interface TimerView {
  status: TimerStatus
  phase: Phase
  next: Phase | null
  remainingMs: number
  /** Whole seconds to show. Rounds up, so 0 is only reached when the phase is over. */
  seconds: number
  /** Whole seconds since the phase began, for modes that count up. */
  elapsedSeconds: number
  /** Share of the phase still left, 1 to 0. */
  fraction: number
  round: number
  totalRounds: number
  count: number
  /** Finished by hand, and the clock would still be going, so it can be undone. */
  canUndoFinish: boolean
}

/** Longest a phase can be stretched to with adjust(). */
export const MAX_PHASE_MS = 60 * 60 * 1000

/**
 * Length of a stopwatch with no time cap. It is an ordinary phase that happens to be very
 * long, so counting up runs on the same wall-clock maths as everything else.
 */
export const OPEN_ENDED_MS = 10 * 60 * 60 * 1000

export const MAX_COUNT = 999

export function startTimer(phases: Phase[], now: number): TimerState {
  const first = phases[0]
  if (!first) throw new Error('A workout needs at least one phase')
  return {
    status: 'running',
    phases,
    index: 0,
    phaseEndsAt: now + first.durationMs,
    pausedRemainingMs: 0,
    finishedAt: null,
    count: 0,
  }
}

/**
 * Bring a running timer up to date. Walks through every phase that ended since the
 * last look, chaining each one from the exact end of the previous phase so no
 * lateness accumulates. Returns the same object when nothing changed.
 */
export function syncTimer(state: TimerState, now: number): TimerState {
  if (state.status !== 'running') return state

  let { index, phaseEndsAt } = state
  const duration = state.phases[index]!.durationMs
  // More time left than the phase is long means the device clock was set backwards.
  // Restart the phase from here instead of leaving the timer stuck.
  if (phaseEndsAt - now > duration) return { ...state, phaseEndsAt: now + duration }
  if (now < phaseEndsAt) return state

  while (now >= phaseEndsAt) {
    const next = state.phases[index + 1]
    if (!next) {
      return { ...state, status: 'done', index, phaseEndsAt, finishedAt: phaseEndsAt }
    }
    index += 1
    phaseEndsAt += next.durationMs
  }
  return { ...state, index, phaseEndsAt }
}

export function pauseTimer(state: TimerState, now: number): TimerState {
  const current = syncTimer(state, now)
  if (current.status !== 'running') return current
  return { ...current, status: 'paused', pausedRemainingMs: remainingIn(current, now) }
}

export function resumeTimer(state: TimerState, now: number): TimerState {
  if (state.status !== 'paused') return state
  return {
    ...state,
    status: 'running',
    phaseEndsAt: now + state.pausedRemainingMs,
    pausedRemainingMs: 0,
  }
}

/** Jump to the start of the next phase. Skipping the last phase finishes the workout. */
export function skipPhase(state: TimerState, now: number): TimerState {
  const current = syncTimer(state, now)
  if (current.status === 'done') return current
  // The phase ended on its own just before the tap landed: that already was the skip.
  if (current.index !== state.index) return current

  // Leave the skipped phase as long as it really lasted, so the total time stays true.
  const phase = current.phases[current.index]!
  const spentMs = Math.max(1, phase.durationMs - remainingIn(current, now))
  const phases = current.phases.with(current.index, { ...phase, durationMs: spentMs, skipped: true })

  const next = current.phases[current.index + 1]
  if (!next) {
    return { ...current, phases, status: 'done', phaseEndsAt: now, pausedRemainingMs: 0, finishedAt: now }
  }
  const moved = { ...current, phases, index: current.index + 1 }
  return current.status === 'paused'
    ? { ...moved, pausedRemainingMs: next.durationMs }
    : { ...moved, phaseEndsAt: now + next.durationMs }
}

/** Stop now and keep the time on the clock. */
export function finishTimer(state: TimerState, now: number): TimerState {
  const current = syncTimer(state, now)
  if (current.status === 'done') return current
  return {
    ...current,
    status: 'done',
    // Kept while running so undo can carry on as if the clock never stopped.
    phaseEndsAt: current.status === 'running' ? current.phaseEndsAt : 0,
    pausedRemainingMs: remainingIn(current, now),
    finishedAt: now,
  }
}

/**
 * Take back a finish: a running clock picks up where it would have been, a paused one stays
 * paused. Too late once that running clock would have run out.
 */
export function undoFinish(state: TimerState, now: number): TimerState {
  if (!canUndoFinish(state, now)) return state
  if (state.phaseEndsAt === 0) return { ...state, status: 'paused', finishedAt: null }
  return syncTimer({ ...state, status: 'running', pausedRemainingMs: 0, finishedAt: null }, now)
}

/** Add or take away a counted round. Works after the buzzer too, for a round that just made it. */
export function countRound(state: TimerState, delta: 1 | -1): TimerState {
  const count = Math.min(MAX_COUNT, Math.max(0, state.count + delta))
  return count === state.count ? state : { ...state, count }
}

/** Add or remove time from the current phase. Removing all that is left finishes the phase. */
export function adjustPhase(state: TimerState, deltaMs: number, now: number): TimerState {
  const current = syncTimer(state, now)
  const phase = current.phases[current.index]
  if (current.status === 'done' || !phase) return current

  const before = remainingIn(current, now)
  const after = Math.min(before + deltaMs, MAX_PHASE_MS)
  if (after <= 0) return skipPhase(current, now)

  // Keep elapsed time intact: only the length of the phase changes.
  const phases = current.phases.with(current.index, {
    ...phase,
    durationMs: phase.durationMs + (after - before),
  })
  return current.status === 'paused'
    ? { ...current, phases, pausedRemainingMs: after }
    : { ...current, phases, phaseEndsAt: now + after }
}

/** Time spent working and resting so far. Leaves out the get-ready countdown and any pauses. */
export function totalElapsedMs(state: TimerState, now: number): number {
  const current = syncTimer(state, now)
  const spentMs = current.phases
    .slice(0, current.index + 1)
    .reduce((sum, phase) => (phase.kind === 'prep' ? sum : sum + phase.durationMs), 0)
  const inPrep = current.phases[current.index]!.kind === 'prep'
  return inPrep ? 0 : spentMs - remainingIn(current, now)
}

/** Work phases that ran to their end. A skipped one does not count. */
export function completedRounds(state: TimerState): number {
  const ranOut = state.status === 'done' && state.pausedRemainingMs === 0
  return state.phases
    .slice(0, ranOut ? state.index + 1 : state.index)
    .filter((phase) => phase.kind === 'work' && !phase.skipped).length
}

export function viewTimer(state: TimerState, now: number): TimerView {
  const current = syncTimer(state, now)
  const phase = current.phases[current.index]!
  const remainingMs = remainingIn(current, now)
  return {
    status: current.status,
    phase,
    next: current.phases[current.index + 1] ?? null,
    remainingMs,
    seconds: Math.ceil(remainingMs / 1000),
    elapsedSeconds: Math.floor((phase.durationMs - remainingMs) / 1000),
    // An open-ended stopwatch has nothing to run out of, so it stays full.
    fraction: phase.durationMs === OPEN_ENDED_MS ? 1 : remainingMs / phase.durationMs,
    round: Math.max(1, phase.round),
    totalRounds: current.phases.at(-1)!.round,
    count: current.count,
    canUndoFinish: canUndoFinish(current, now),
  }
}

function canUndoFinish(state: TimerState, now: number): boolean {
  if (state.status !== 'done' || state.pausedRemainingMs <= 0) return false
  const wasPaused = state.phaseEndsAt === 0
  return wasPaused || now < state.phaseEndsAt
}

function remainingIn(state: TimerState, now: number): number {
  if (state.status !== 'running') return state.pausedRemainingMs
  return Math.max(0, state.phaseEndsAt - now)
}
