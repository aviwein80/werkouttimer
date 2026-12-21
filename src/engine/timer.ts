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
}

export type TimerStatus = 'running' | 'paused' | 'done'

export interface TimerState {
  status: TimerStatus
  phases: Phase[]
  index: number
  /** Wall-clock end of the current phase. Only meaningful while running. */
  phaseEndsAt: number
  /** Time left in the current phase. Only meaningful while paused. */
  pausedRemainingMs: number
  /** Wall-clock moment the workout finished, or null. */
  finishedAt: number | null
}

export interface TimerView {
  status: TimerStatus
  phase: Phase
  next: Phase | null
  remainingMs: number
  /** Whole seconds to show. Rounds up, so 0 is only reached when the phase is over. */
  seconds: number
  /** Share of the phase still left, 1 to 0. */
  fraction: number
  round: number
  totalRounds: number
}

/** Longest a phase can be stretched to with adjust(). */
export const MAX_PHASE_MS = 60 * 60 * 1000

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

  const next = current.phases[current.index + 1]
  if (!next) {
    return { ...current, status: 'done', phaseEndsAt: now, pausedRemainingMs: 0, finishedAt: now }
  }
  const moved = { ...current, index: current.index + 1 }
  return current.status === 'paused'
    ? { ...moved, pausedRemainingMs: next.durationMs }
    : { ...moved, phaseEndsAt: now + next.durationMs }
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
    fraction: phase.durationMs > 0 ? remainingMs / phase.durationMs : 0,
    round: Math.max(1, phase.round),
    totalRounds: current.phases.at(-1)!.round,
  }
}

function remainingIn(state: TimerState, now: number): number {
  if (state.status === 'done') return 0
  if (state.status === 'paused') return state.pausedRemainingMs
  return Math.max(0, state.phaseEndsAt - now)
}
