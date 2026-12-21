import { syncTimer, type PhaseKind, type TimerState } from './timer.ts'

export type CueKind = 'tick' | 'prep' | 'work' | 'rest' | 'complete'

export interface Cue {
  kind: CueKind
  /** Wall-clock moment the cue should sound. */
  at: number
}

const TICKS_MS = [3000, 2000, 1000]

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
export function upcomingCues(state: TimerState, now: number, horizonMs: number): Cue[] {
  const current = syncTimer(state, now)
  if (current.status !== 'running') return []

  const cues: Cue[] = []
  const limit = now + horizonMs
  let endsAt = current.phaseEndsAt

  for (let i = current.index; i < current.phases.length; i++) {
    const phase = current.phases[i]!
    const startsAt = endsAt - phase.durationMs
    if (startsAt > limit) break

    for (const before of TICKS_MS) {
      const at = endsAt - before
      if (at > startsAt && at > now && at <= limit) cues.push({ kind: 'tick', at })
    }

    const next = current.phases[i + 1]
    if (endsAt > now && endsAt <= limit) {
      cues.push({ kind: next ? ENTRY_CUE[next.kind] : 'complete', at: endsAt })
    }
    if (next) endsAt += next.durationMs
  }
  return cues
}
