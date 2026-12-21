import { clampTo, type Range } from '../engine/workout.ts'
import { formatDigits } from './format.ts'

/** What a plain typed number means. Durations also accept m:ss. */
export type Unit = 'seconds' | 'minutes' | 'count'

export interface Typed {
  /** The value to use, or null if the text does not make one. */
  value: number | null
  /** Why the value is not what was typed. Null when it is, and for an empty field. */
  note: string | null
}

const EXPECTED: Record<Unit, string> = {
  seconds: 'Whole seconds or m:ss',
  minutes: 'Whole minutes or m:ss',
  count: 'Whole numbers only',
}

/**
 * Reads what was typed into a field. Anything that is not a whole number or m:ss is refused
 * outright, never patched up: dropping the dot from "2.5" would make it 25.
 */
export function readTyped(text: string, unit: Unit, range: Range): Typed {
  const trimmed = text.trim()
  if (trimmed === '') return { value: null, note: null }
  const typed = unit === 'count' ? parseCount(trimmed) : parseDuration(trimmed, unit === 'minutes' ? 60 : 1)
  if (typed === null) return { value: null, note: EXPECTED[unit] }

  const value = clampTo(range, typed)
  const show = (n: number) => (unit === 'count' ? String(n) : formatDigits(n, 'm:ss'))
  if (value > typed) return { value, note: `Minimum ${show(value)}` }
  if (value < typed) return { value, note: `Maximum ${show(value)}` }
  return { value, note: null }
}

/**
 * Reads "1:30" as a minute and a half, and a plain number in the given unit: "90" is 90
 * seconds, or 90 minutes for time caps. Null if it is neither.
 */
export function parseDuration(text: string, plainUnitSec: 1 | 60 = 1): number | null {
  const match = /^(?:(\d+):([0-5]?\d)|(\d+))$/.exec(text)
  if (!match) return null
  return match[3] === undefined ? Number(match[1]) * 60 + Number(match[2]) : Number(match[3]) * plainUnitSec
}

function parseCount(text: string): number | null {
  return /^\d+$/.test(text) ? Number(text) : null
}
