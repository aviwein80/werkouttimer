import { entryCue, upcomingCues, type CueKind } from '../engine/cues.ts'
import {
  adjustPhase,
  pauseTimer,
  resumeTimer,
  skipPhase,
  startTimer,
  syncTimer,
  viewTimer,
  type Phase,
  type TimerState,
  type TimerView,
} from '../engine/timer.ts'
import { CuePlayer, type SoundStatus } from './audio.ts'
import { loadSession, saveSession, type Session } from './storage.ts'
import { ScreenWakeLock } from './wakeLock.ts'

export interface WorkoutSnapshot {
  /** Null when no workout is active. */
  view: TimerView | null
  /** A rest timer has no work phases, and gets the -15s / +15s buttons. */
  isRestTimer: boolean
  locked: boolean
  sound: SoundStatus
  /** Goes up by one on every phase change, to trigger the full-screen pulse. */
  pulse: number
}

/** Background tabs may only wake once a minute, so book cues further ahead than that. */
const CUE_HORIZON_MS = 90_000
/** Do not buzz for a phase change noticed long after it happened. */
const FRESH_MS = 1500

const VIBRATION: Record<CueKind, number[]> = {
  tick: [],
  prep: [40],
  work: [200],
  rest: [90, 70, 90],
  complete: [200, 100, 200, 100, 400],
}

/**
 * Owns the active workout and connects the pure engine to the device: storage, sound,
 * vibration, wake lock and page visibility. React only reads snapshots from it.
 */
class WorkoutStore {
  #session: Session | null = loadSession(Date.now())
  #pulse = 0
  #listeners = new Set<() => void>()
  #wakeLock = new ScreenWakeLock()
  #audio = new CuePlayer(() => {
    this.sync()
    this.#bookCues(Date.now())
    this.#publish()
  })
  #snapshot = this.#buildSnapshot()

  // --- React bindings -------------------------------------------------------

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }

  getSnapshot = (): WorkoutSnapshot => this.#snapshot

  /** Share of the current phase left right now. Read every frame by the draining fill. */
  fraction(): number {
    return this.#session ? viewTimer(this.#session.timer, Date.now()).fraction : 0
  }

  // --- Actions --------------------------------------------------------------

  /** Must be called directly from a tap or key handler, so iOS allows sound. */
  start(phases: Phase[]): void {
    this.#audio.unlock()
    const now = Date.now()
    this.#session = { timer: startTimer(phases, now), locked: false, savedAt: now }
    this.#announce()
    this.#commit(now)
  }

  togglePause(): void {
    this.#audio.unlock()
    this.#apply((timer, now) =>
      timer.status === 'paused' ? resumeTimer(timer, now) : pauseTimer(timer, now),
    )
  }

  skip(): void {
    // If the phase ran out just before the tap landed, that already was the skip.
    const index = this.#session?.timer.index
    this.sync()
    if (this.#session?.timer.index === index) this.#apply(skipPhase)
  }

  adjust(deltaSec: number): void {
    this.#apply((timer, now) => adjustPhase(timer, deltaSec * 1000, now))
  }

  reset(): void {
    this.#session = null
    this.#commit(Date.now())
  }

  setLocked(locked: boolean): void {
    if (!this.#session) return
    this.#session = { ...this.#session, locked }
    this.#commit(Date.now())
  }

  /** Recompute everything from the wall clock. Cheap, and safe to call at any time. */
  sync(): void {
    const session = this.#session
    if (!session) return
    const now = Date.now()
    const timer = syncTimer(session.timer, now)

    if (timer !== session.timer) {
      const changedPhase = timer.index !== session.timer.index || timer.status === 'done'
      this.#session = { ...session, timer, locked: session.locked && timer.status !== 'done' }
      if (changedPhase) {
        this.#pulse += 1
        const enteredAt =
          timer.finishedAt ?? timer.phaseEndsAt - timer.phases[timer.index]!.durationMs
        // The tone itself was booked in advance, so only the buzz is needed here.
        if (now - enteredAt < FRESH_MS) vibrate(entryCue(timer))
      }
      this.#commit(now)
      return
    }
    this.#publish()
  }

  /** Attach page listeners. Returns a function that detaches them. */
  connect(): () => void {
    const onReturn = () => {
      if (document.visibilityState !== 'visible') return
      this.#audio.resume()
      void this.#wakeLock.refresh()
      this.sync()
      this.#bookCues(Date.now())
    }
    // After a reload or an interruption the browser needs a fresh tap before any sound.
    const onGesture = () => {
      if (this.#session?.timer.status === 'running' && this.#audio.status === 'off') {
        this.#audio.unlock()
      }
    }
    const heartbeat = setInterval(() => {
      this.sync()
      this.#bookCues(Date.now())
    }, 1000)

    document.addEventListener('visibilitychange', onReturn)
    window.addEventListener('focus', onReturn)
    window.addEventListener('pageshow', onReturn)
    const gestures = ['click', 'touchend', 'keydown'] as const
    for (const type of gestures) document.addEventListener(type, onGesture, true)
    this.#wakeLock.set(this.#session?.timer.status === 'running')

    return () => {
      clearInterval(heartbeat)
      document.removeEventListener('visibilitychange', onReturn)
      window.removeEventListener('focus', onReturn)
      window.removeEventListener('pageshow', onReturn)
      for (const type of gestures) document.removeEventListener(type, onGesture, true)
      this.#wakeLock.set(false)
    }
  }

  // --- Internals ------------------------------------------------------------

  #apply(change: (timer: TimerState, now: number) => TimerState): void {
    // Settle any phase change that is already due before acting on the tap.
    this.sync()
    if (!this.#session) return
    const now = Date.now()
    const before = this.#session.timer
    const timer = change(before, now)
    if (timer === before) return
    this.#session = { ...this.#session, timer }
    if (timer.index !== before.index || timer.status === 'done') this.#announce()
    this.#commit(now)
  }

  /** Signal a phase the user just moved into by hand. */
  #announce(): void {
    if (!this.#session) return
    const cue = entryCue(this.#session.timer)
    this.#pulse += 1
    this.#audio.playNow(cue)
    vibrate(cue)
  }

  #commit(now: number): void {
    if (this.#session) this.#session = { ...this.#session, savedAt: now }
    saveSession(this.#session)
    this.#wakeLock.set(this.#session?.timer.status === 'running')
    this.#bookCues(now)
    this.#publish()
  }

  #bookCues(now: number): void {
    const timer = this.#session?.timer
    this.#audio.schedule(timer ? upcomingCues(timer, now, CUE_HORIZON_MS) : [], now)
  }

  #publish(): void {
    const next = this.#buildSnapshot()
    if (sameSnapshot(this.#snapshot, next)) return
    this.#snapshot = next
    for (const listener of this.#listeners) listener()
  }

  #buildSnapshot(): WorkoutSnapshot {
    const timer = this.#session?.timer
    return {
      view: timer ? viewTimer(timer, Date.now()) : null,
      isRestTimer: timer !== undefined && !timer.phases.some((p) => p.kind === 'work'),
      locked: this.#session?.locked ?? false,
      sound: this.#audio.status,
      pulse: this.#pulse,
    }
  }
}

/** True when nothing visible differs, so React can skip the frame. */
function sameSnapshot(a: WorkoutSnapshot, b: WorkoutSnapshot): boolean {
  return (
    a.locked === b.locked &&
    a.sound === b.sound &&
    a.pulse === b.pulse &&
    a.view?.seconds === b.view?.seconds &&
    a.view?.status === b.view?.status &&
    a.view?.phase === b.view?.phase
  )
}

/** Android only: iPhones do not offer vibration to web apps. */
function vibrate(cue: CueKind): void {
  if (!('vibrate' in navigator)) return
  navigator.vibrate(VIBRATION[cue])
}

export const workoutStore = new WorkoutStore()
