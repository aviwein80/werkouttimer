import { syncTimer, type Phase, type PhaseKind, type TimerState } from './timer.ts'

export type CueKind = 'tick' | 'prep' | 'work' | 'rest' | 'complete' | 'halfway' | 'warning'

export interface Cue {
  kind: CueKind
  /** Wall-clock moment the cue should sound. */
  at: number
}

export interface CueOptions {
  /** 3-2-1 before every phase change. */
  ticks: boolean
  /** Midpoint of each work phase. */
  halfway: boolean
  /** 10 seconds before a work phase ends. */
  warning: boolean
  /** Shortest work phase that gets the warning. Short intervals are over before it helps. */
  warningMinMs: number
}

export const LONG_WORK_MS = 60_000

const DEFAULT_OPTIONS: CueOptions = {
  ticks: true,
  halfway: false,
  warning: false,
  warningMinMs: LONG_WORK_MS,
}

const TICKS_MS = [3000, 2000, 1000]
const WARNING_MS = 10_000
/** Below this the halfway point crowds the start tone and the 3-2-1. */
const HALFWAY_MIN_MS = 20_000

const ENTRY_CUE: Record<PhaseKind, CueKind> = { prep: 'prep', work: 'work', rest: 'rest' }

/** The cue for whatever the timer has just moved into. */
export function entryCue(state: TimerState): CueKind {
  return state.status === 'done' ? 'complete' : ENTRY_CUE[state.phases[state.index]!.kind]
}

/**
 * Every cue due in the next `horizonMs`, in order. The audio layer books these on the
 * sound card's own clock, so they stay on time even when the browser throttles timers
 * in a background tab.
 */
export function upcomingCues(
  state: TimerState,
  now: number,
  horizonMs: number,
  options: CueOptions = DEFAULT_OPTIONS,
): Cue[] {
  const current = syncTimer(state, now)
  if (current.status !== 'running') return []

  const cues: Cue[] = []
  const limit = now + horizonMs
  let endsAt = current.phaseEndsAt

  for (let i = current.index; i < current.phases.length; i++) {
    const phase = current.phases[i]!
    const next = current.phases[i + 1]
    if (endsAt - phase.durationMs > limit) break

    const all = [
      ...cuesWithin(phase, endsAt, options),
      { kind: next ? ENTRY_CUE[next.kind] : 'complete', at: endsAt } satisfies Cue,
    ]
    cues.push(...all.filter((cue) => cue.at > now && cue.at <= limit))
    if (next) endsAt += next.durationMs
  }
  return cues
}

function cuesWithin(phase: Phase, endsAt: number, options: CueOptions): Cue[] {
  const { kind, durationMs } = phase
  const cues: Cue[] = []
  const warns = options.warning && kind === 'work' && durationMs >= options.warningMinMs && durationMs > WARNING_MS

  if (options.halfway && kind === 'work' && durationMs >= HALFWAY_MIN_MS) {
    // At exactly 20 seconds the two would land on top of each other: the warning wins.
    if (!(warns && durationMs / 2 === WARNING_MS)) cues.push({ kind: 'halfway', at: endsAt - durationMs / 2 })
  }
  if (warns) cues.push({ kind: 'warning', at: endsAt - WARNING_MS })
  if (options.ticks) {
    for (const before of TICKS_MS) if (before < durationMs) cues.push({ kind: 'tick', at: endsAt - before })
  }
  return cues.sort((a, b) => a.at - b.at)
}
