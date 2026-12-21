/** 95 -> "1:35", 3725 -> "1:02:05" */
export function formatClock(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec))
  const hours = Math.floor(s / 3600)
  const minutes = Math.floor((s % 3600) / 60)
  const seconds = pad(s % 60)
  return hours > 0 ? `${hours}:${pad(minutes)}:${seconds}` : `${minutes}:${seconds}`
}

export type DigitLayout = 'ss' | 'm:ss' | 'mm:ss' | 'mmm:ss'

/**
 * Digit layout for a whole phase, picked from its length rather than from the time
 * left, so the numbers never change size or shift partway through a countdown.
 */
export function digitLayout(phaseMs: number): DigitLayout {
  const sec = Math.ceil(phaseMs / 1000)
  if (sec < 60) return 'ss'
  if (sec < 600) return 'm:ss'
  return sec < 6000 ? 'mm:ss' : 'mmm:ss'
}

export function formatDigits(seconds: number, layout: DigitLayout): string {
  if (layout === 'ss') return pad(seconds)
  const minutes = Math.floor(seconds / 60)
  return `${layout === 'm:ss' ? minutes : pad(minutes)}:${pad(seconds % 60)}`
}

/**
 * Reads "1:30" as a minute and a half, and a plain number in the given unit: "90" is 90
 * seconds, or 90 minutes for time caps. Null if it is neither.
 */
export function parseDuration(text: string, plainUnitSec: 1 | 60 = 1): number | null {
  const match = /^(?:(\d{1,3}):)?(\d{1,4})$/.exec(text.trim())
  if (!match) return null
  if (match[1] === undefined) return Number(match[2]) * plainUnitSec
  return Number(match[1]) * 60 + Number(match[2])
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}
