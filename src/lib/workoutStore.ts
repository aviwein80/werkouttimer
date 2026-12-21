import { entryCue, LONG_WORK_MS, upcomingCues, type CueKind, type CueOptions } from '../engine/cues.ts'
import {
  adjustPhase,
  countRound,
  finishTimer,
  pauseTimer,
  resumeTimer,
  skipPhase,
  startTimer,
  syncTimer,
  undoFinish,
  viewTimer,
  type TimerState,
  type TimerView,
} from '../engine/timer.ts'
import { buildPhases, type Mode, type WorkoutSettings } from '../engine/workout.ts'
import { CuePlayer, type SoundStatus } from './audio.ts'
import { loadPreferences, loadSession, saveSession, type Preferences, type Session } from './storage.ts'
import { ScreenWakeLock } from './wakeLock.ts'

export interface WorkoutSnapshot {
  /** Null when no workout is active. */
  view: TimerView | null
  mode: Mode
  countsRounds: boolean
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
  halfway: [],
  warning: [],
}

/**
 * Owns the active workout and connects the pure engine to the device: storage, sound,
 * vibration, wake lock and page visibility. React only reads snapshots from it.
 */
class WorkoutStore {
  #session: Session | null = loadSession(Date.now())
  #preferences: Preferences = loadPreferences()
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
  start(settings: WorkoutSettings): void {
    const { mode } = settings
    const bell = mode === 'boxing' && settings.boxing.bell
    // Sound first: opening the audio device can take a moment, and the clock must not
    // already be running when it does, or the first tone comes in late.
    this.#configureAudio(bell)
    this.#audio.unlock()

    const now = Date.now()
    this.#session = {
      mode,
      bell,
      countsRounds: mode === 'amrap' || (mode === 'forTime' && settings.forTime.countRounds),
      timer: startTimer(buildPhases(settings, this.#preferences.prepSec), now),
      locked: false,
      savedAt: now,
    }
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

  /** Stop the clock early and keep the time on it. */
  finish(): void {
    this.#apply(finishTimer)
  }

  undoFinish(): void {
    this.#audio.unlock()
    this.#apply(undoFinish)
  }

  countRound(delta: 1 | -1): void {
    this.#apply((timer) => countRound(timer, delta))
    if ('vibrate' in navigator) navigator.vibrate(15)
  }

  setPreferences(preferences: Preferences): void {
    this.#preferences = preferences
    this.#configureAudio()
    this.#publish()
  }

  /** Play a short sample so volume can be set by ear. Call from a tap. */
  testSound(): void {
    this.#audio.unlock()
    this.#audio.playNow('work')
    this.#audio.playNow('rest', 0.9)
  }

  reset(): void {
    this.#session = null
    this.#configureAudio()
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
    this.#configureAudio()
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

  /** Boxing rings its bell over the chosen pack, but mute always wins. */
  #configureAudio(bell = this.#session?.bell ?? false): void {
    const { sound, volume, loud } = this.#preferences
    const pack = bell && sound !== 'mute' ? 'bell' : sound
    this.#audio.configure({ pack, volume, loud })
  }

  #apply(change: (timer: TimerState, now: number) => TimerState): void {
    // Settle any phase change that is already due before acting on the tap.
    this.sync()
    if (!this.#session) return
    const now = Date.now()
    const before = this.#session.timer
    const timer = change(before, now)
    if (timer === before) return
    this.#session = { ...this.#session, timer }
    const justFinished = timer.status === 'done' && before.status !== 'done'
    if (timer.index !== before.index || justFinished) this.#announce()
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
    const session = this.#session
    if (!session) return this.#audio.schedule([], now)
    const { ticks, halfway, warning } = this.#preferences
    const options: CueOptions = {
      ticks,
      halfway,
      warning,
      // Boxers expect the clacker in every round, however short.
      warningMinMs: session.mode === 'boxing' ? 0 : LONG_WORK_MS,
    }
    this.#audio.schedule(upcomingCues(session.timer, now, CUE_HORIZON_MS, options), now)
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
      mode: this.#session?.mode ?? 'intervals',
      countsRounds: this.#session?.countsRounds ?? false,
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
    a.view?.count === b.view?.count &&
    a.view?.phase === b.view?.phase
  )
}

/** Android only: iPhones do not offer vibration to web apps. */
function vibrate(cue: CueKind): void {
  if (!('vibrate' in navigator)) return
  navigator.vibrate(VIBRATION[cue])
}

export const workoutStore = new WorkoutStore()
