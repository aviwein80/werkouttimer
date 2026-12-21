import { syncTimer, type Phase, type TimerState } from '../engine/timer.ts'
import {
  clampTo,
  DEFAULT_SETTINGS,
  REST_RANGE,
  REST_TIMER_RANGE,
  ROUNDS_RANGE,
  WORK_RANGE,
  type IntervalSettings,
  type Range,
  type WorkoutSettings,
} from '../engine/workout.ts'

export type ThemeChoice = 'dark' | 'light' | 'system'

export interface Session {
  timer: TimerState
  locked: boolean
  /** When this record was last written. */
  savedAt: number
}

const SETTINGS_KEY = 'workout-timer:settings:v1'
const SESSION_KEY = 'workout-timer:session:v1'
/** Also read by the inline script in index.html. */
const THEME_KEY = 'workout-timer:theme'

/** A finished workout is still worth showing for a while, then the app opens fresh. */
const KEEP_DONE_MS = 60 * 60 * 1000
const KEEP_PAUSED_MS = 12 * 60 * 60 * 1000

// Storage can be missing or full (private browsing, embedded previews). The timer still
// works without it, so failures are ignored on purpose.
function read(key: string): unknown {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? null : JSON.parse(raw)
  } catch {
    return null
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* see above */
  }
}

export function loadSettings(): WorkoutSettings {
  return parseSettings(read(SETTINGS_KEY))
}

export function saveSettings(settings: WorkoutSettings): void {
  write(SETTINGS_KEY, settings)
}

export function loadSession(now: number): Session | null {
  return recoverSession(read(SESSION_KEY), now)
}

export function saveSession(session: Session | null): void {
  if (session) return write(SESSION_KEY, session)
  try {
    localStorage.removeItem(SESSION_KEY)
  } catch {
    /* see above */
  }
}

export function loadTheme(): ThemeChoice {
  const value = read(THEME_KEY)
  return value === 'light' || value === 'system' ? value : 'dark'
}

export function saveTheme(theme: ThemeChoice): void {
  write(THEME_KEY, theme)
}

/** Fill in anything missing or out of range with defaults. */
export function parseSettings(raw: unknown): WorkoutSettings {
  if (!isRecord(raw)) return DEFAULT_SETTINGS
  const { mode } = raw
  const rest = isRecord(raw.rest) ? raw.rest : {}
  return {
    mode: mode === 'tabata' || mode === 'rest' ? mode : 'intervals',
    intervals: parseIntervals(raw.intervals, DEFAULT_SETTINGS.intervals),
    tabata: parseIntervals(raw.tabata, DEFAULT_SETTINGS.tabata),
    rest: {
      restSec: num(rest.restSec, REST_TIMER_RANGE, DEFAULT_SETTINGS.rest.restSec),
      prep: bool(rest.prep, DEFAULT_SETTINGS.rest.prep),
    },
  }
}

/** Rebuild an active workout from storage and bring it up to the present moment. */
export function recoverSession(raw: unknown, now: number): Session | null {
  if (!isRecord(raw) || !isTimerState(raw.timer)) return null
  const savedAt = typeof raw.savedAt === 'number' ? raw.savedAt : 0
  const timer = syncTimer(raw.timer, now)

  if (timer.status === 'done' && now - (timer.finishedAt ?? 0) > KEEP_DONE_MS) return null
  if (timer.status === 'paused' && now - savedAt > KEEP_PAUSED_MS) return null
  return { timer, locked: raw.locked === true && timer.status !== 'done', savedAt }
}

function parseIntervals(raw: unknown, fallback: IntervalSettings): IntervalSettings {
  const r = isRecord(raw) ? raw : {}
  return {
    workSec: num(r.workSec, WORK_RANGE, fallback.workSec),
    restSec: num(r.restSec, REST_RANGE, fallback.restSec),
    rounds: num(r.rounds, ROUNDS_RANGE, fallback.rounds),
    skipFinalRest: bool(r.skipFinalRest, fallback.skipFinalRest),
    prep: bool(r.prep, fallback.prep),
  }
}

function isTimerState(v: unknown): v is TimerState {
  return (
    isRecord(v) &&
    (v.status === 'running' || v.status === 'paused' || v.status === 'done') &&
    Array.isArray(v.phases) &&
    v.phases.every(isPhase) &&
    Number.isInteger(v.index) &&
    v.phases[v.index as number] !== undefined &&
    Number.isFinite(v.phaseEndsAt) &&
    Number.isFinite(v.pausedRemainingMs) &&
    (v.finishedAt === null || Number.isFinite(v.finishedAt))
  )
}

function isPhase(v: unknown): v is Phase {
  return (
    isRecord(v) &&
    (v.kind === 'prep' || v.kind === 'work' || v.kind === 'rest') &&
    typeof v.durationMs === 'number' &&
    v.durationMs > 0 &&
    Number.isInteger(v.round)
  )
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function num(v: unknown, range: Range, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? clampTo(range, v) : fallback
}

function bool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback
}
