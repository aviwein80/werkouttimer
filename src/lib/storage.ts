import { syncTimer, type Phase, type TimerState } from '../engine/timer.ts'
import { MAX_HISTORY, putEntry, removeEntry, type HistoryEntry } from '../engine/history.ts'
import { MAX_NAME_LENGTH, STARTER_PRESETS, type Preset } from '../engine/presets.ts'
import {
  BOXING_REST_RANGE,
  BOXING_ROUNDS_RANGE,
  BOXING_WORK_RANGE,
  CAP_RANGE,
  clampTo,
  currentConfig,
  DEFAULT_SETTINGS,
  EVERY_RANGE,
  MODES,
  PREP_CHOICES_SEC,
  REST_RANGE,
  REST_TIMER_RANGE,
  ROUNDS_RANGE,
  WORK_RANGE,
  type IntervalSettings,
  type Mode,
  type ModeConfig,
  type ModeSettings,
  type Range,
  type WorkoutSettings,
} from '../engine/workout.ts'

export type ThemeChoice = 'dark' | 'light' | 'system'

export const SOUND_PACKS = [
  { value: 'beeps', label: 'Clean beeps' },
  { value: 'bell', label: 'Boxing bell' },
  { value: 'chime', label: 'Soft chime' },
  { value: 'mute', label: 'Mute' },
] as const

export type SoundPack = (typeof SOUND_PACKS)[number]['value']

/** App-wide choices from the settings drawer. They apply to every mode. */
export interface Preferences {
  sound: SoundPack
  /** 0 to 100. */
  volume: number
  ticks: boolean
  halfway: boolean
  warning: boolean
  /** Play over the iPhone silent switch, at the cost of pausing music. */
  loud: boolean
  prepSec: number
  flash: boolean
}

export const DEFAULT_PREFERENCES: Preferences = {
  sound: 'beeps',
  volume: 100,
  ticks: true,
  halfway: false,
  warning: true,
  loud: false,
  prepSec: 10,
  flash: true,
}

export interface Session {
  mode: Mode
  /** Exactly what is being run, for Restart and for the history. */
  config: ModeConfig
  presetName: string | null
  /** Wall-clock moment of the tap on Start. Doubles as the workout's id in the history. */
  startedAt: number
  /** Boxing rings its own bell unless the user turned that off. */
  bell: boolean
  /** Show the tap-to-count round counter. */
  countsRounds: boolean
  timer: TimerState
  locked: boolean
  /** When this record was last written. */
  savedAt: number
}

const SETTINGS_KEY = 'workout-timer:settings:v1'
const SESSION_KEY = 'workout-timer:session:v1'
const PREFERENCES_KEY = 'workout-timer:preferences:v1'
const PRESETS_KEY = 'workout-timer:presets:v1'
const LAST_PRESET_KEY = 'workout-timer:last-preset:v1'
const HISTORY_KEY = 'workout-timer:history:v1'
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

export function loadPreferences(): Preferences {
  return parsePreferences(read(PREFERENCES_KEY))
}

export function savePreferences(preferences: Preferences): void {
  write(PREFERENCES_KEY, preferences)
}

export function loadPresets(): Preset[] {
  return parsePresets(read(PRESETS_KEY))
}

export function savePresets(presets: Preset[]): void {
  write(PRESETS_KEY, presets)
}

/** Id of the preset last loaded or saved. */
export function loadLastPreset(): string | null {
  const id = read(LAST_PRESET_KEY)
  return typeof id === 'string' ? id : null
}

export function saveLastPreset(id: string | null): void {
  write(LAST_PRESET_KEY, id)
}

export function loadHistory(): HistoryEntry[] {
  return parseHistory(read(HISTORY_KEY))
}

export function saveHistory(history: HistoryEntry[]): void {
  write(HISTORY_KEY, history)
}

/** Add one workout to the stored history, or update it if it is already there. */
export function recordEntry(entry: HistoryEntry): void {
  saveHistory(putEntry(loadHistory(), entry))
}

export function forgetEntry(id: string): void {
  const history = loadHistory()
  const rest = removeEntry(history, id)
  if (rest.length < history.length) saveHistory(rest)
}

/** Ask the browser not to clear saved data when space runs low. Fine if it says no. */
export function keepStorage(): void {
  navigator.storage?.persist?.().catch(() => {})
}

/** The saved workout, brought up to `now`. It may be too old to show: see isStale(). */
export function loadSession(now: number): Session | null {
  return parseSession(read(SESSION_KEY), now)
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
  const r = isRecord(raw) ? raw : {}
  const settings = { mode: isMode(r.mode) ? r.mode : DEFAULT_SETTINGS.mode } as WorkoutSettings
  for (const { value: mode } of MODES) Object.assign(settings, { [mode]: PARSE_MODE[mode](r[mode]) })
  return settings
}

export function parsePreferences(raw: unknown): Preferences {
  const r = isRecord(raw) ? raw : {}
  const d = DEFAULT_PREFERENCES
  return {
    sound: SOUND_PACKS.find((p) => p.value === r.sound)?.value ?? d.sound,
    volume: num(r.volume, { min: 0, max: 100, step: 1 }, d.volume),
    ticks: bool(r.ticks, d.ticks),
    halfway: bool(r.halfway, d.halfway),
    warning: bool(r.warning, d.warning),
    loud: bool(r.loud, d.loud),
    prepSec: PREP_CHOICES_SEC.find((sec) => sec === r.prepSec) ?? d.prepSec,
    flash: bool(r.flash, d.flash),
  }
}

/** Nothing stored means a first visit, which gets the starters. An emptied library stays empty. */
export function parsePresets(raw: unknown): Preset[] {
  if (!Array.isArray(raw)) return STARTER_PRESETS
  return raw.flatMap((p: unknown): Preset[] => {
    if (!isRecord(p) || typeof p.id !== 'string' || typeof p.name !== 'string') return []
    const config = parseConfig(p.config)
    return config ? [{ id: p.id, name: p.name.slice(0, MAX_NAME_LENGTH), config }] : []
  })
}

/** Skips damaged entries, so one bad line never costs the rest. */
export function parseHistory(raw: unknown): HistoryEntry[] {
  if (!Array.isArray(raw)) return []
  const entries = raw.flatMap((e: unknown): HistoryEntry[] => {
    if (!isRecord(e) || typeof e.id !== 'string' || !isCount(e.startedAt) || !isCount(e.elapsedSec)) return []
    const config = parseConfig(e.config)
    if (!config) return []
    return [
      {
        id: e.id,
        startedAt: e.startedAt,
        config,
        presetName: typeof e.presetName === 'string' ? e.presetName.slice(0, MAX_NAME_LENGTH) : null,
        elapsedSec: e.elapsedSec,
        rounds: isCount(e.rounds) ? e.rounds : null,
        endedEarly: e.endedEarly === true,
      },
    ]
  })
  return entries.slice(0, MAX_HISTORY)
}

/** Rebuild a saved workout and bring it up to the present moment. */
export function parseSession(raw: unknown, now: number): Session | null {
  if (!isRecord(raw) || !isTimerState(raw.timer)) return null
  const savedAt = typeof raw.savedAt === 'number' ? raw.savedAt : 0
  // Sessions saved by the first version carry no mode or count.
  const saved = { ...raw.timer, count: Number.isInteger(raw.timer.count) ? raw.timer.count : 0 }
  const timer = syncTimer(saved, now)
  const hasWork = timer.phases.some((p) => p.kind === 'work')
  const mode = isMode(raw.mode) ? raw.mode : hasWork ? 'intervals' : 'rest'
  return {
    mode,
    // Sessions from before the history: the setup cannot have changed since they were started.
    config: parseConfig(raw.config) ?? currentConfig({ ...loadSettings(), mode }),
    presetName: typeof raw.presetName === 'string' ? raw.presetName : null,
    startedAt: isCount(raw.startedAt) ? raw.startedAt : savedAt,
    bell: raw.bell === true,
    countsRounds: raw.countsRounds === true,
    timer,
    locked: raw.locked === true && timer.status !== 'done',
    savedAt,
  }
}

/** Too old to open the app on: finished a while ago, or paused and forgotten. */
export function isStale({ timer, savedAt }: Session, now: number): boolean {
  if (timer.status === 'done') return now - (timer.finishedAt ?? 0) > KEEP_DONE_MS
  return timer.status === 'paused' && now - savedAt > KEEP_PAUSED_MS
}

function parseConfig(raw: unknown): ModeConfig | null {
  if (!isRecord(raw) || !isMode(raw.mode)) return null
  return { mode: raw.mode, settings: PARSE_MODE[raw.mode](raw.settings) } as ModeConfig
}

function parseIntervals(raw: unknown, fallback: IntervalSettings): IntervalSettings {
  const r = isRecord(raw) ? raw : {}
  return {
    workSec: num(r.workSec, WORK_RANGE, fallback.workSec),
    restSec: num(r.restSec, REST_RANGE, fallback.restSec),
    rounds: num(r.rounds, ROUNDS_RANGE, fallback.rounds),
    skipFinalRest: bool(r.skipFinalRest, fallback.skipFinalRest),
  }
}

/** One reader per mode, shared by the last-used settings and saved presets. */
const PARSE_MODE: { [M in Mode]: (raw: unknown) => ModeSettings[M] } = {
  intervals: (raw) => parseIntervals(raw, DEFAULT_SETTINGS.intervals),
  tabata: (raw) => parseIntervals(raw, DEFAULT_SETTINGS.tabata),
  rest: (raw) => {
    const r = isRecord(raw) ? raw : {}
    return { restSec: num(r.restSec, REST_TIMER_RANGE, DEFAULT_SETTINGS.rest.restSec) }
  },
  emom: (raw) => {
    const r = isRecord(raw) ? raw : {}
    const d = DEFAULT_SETTINGS.emom
    return { everySec: num(r.everySec, EVERY_RANGE, d.everySec), rounds: num(r.rounds, ROUNDS_RANGE, d.rounds) }
  },
  amrap: (raw) => {
    const r = isRecord(raw) ? raw : {}
    return { capSec: num(r.capSec, CAP_RANGE, DEFAULT_SETTINGS.amrap.capSec) }
  },
  forTime: (raw) => {
    const r = isRecord(raw) ? raw : {}
    const d = DEFAULT_SETTINGS.forTime
    return {
      hasCap: bool(r.hasCap, d.hasCap),
      capSec: num(r.capSec, CAP_RANGE, d.capSec),
      countRounds: bool(r.countRounds, d.countRounds),
    }
  },
  boxing: (raw) => {
    const r = isRecord(raw) ? raw : {}
    const d = DEFAULT_SETTINGS.boxing
    return {
      workSec: num(r.workSec, BOXING_WORK_RANGE, d.workSec),
      restSec: num(r.restSec, BOXING_REST_RANGE, d.restSec),
      rounds: num(r.rounds, BOXING_ROUNDS_RANGE, d.rounds),
      bell: bool(r.bell, d.bell),
    }
  },
}

function isMode(v: unknown): v is Mode {
  return MODES.some((m) => m.value === v)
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

function isCount(v: unknown): v is number {
  return Number.isInteger(v) && (v as number) >= 0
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
