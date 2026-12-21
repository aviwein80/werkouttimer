/** 95 -> "1:35", 3725 -> "1:02:05" */
export function formatClock(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec))
  const hours = Math.floor(s / 3600)
  const minutes = Math.floor((s % 3600) / 60)
  const seconds = pad(s % 60)
  return hours > 0 ? `${hours}:${pad(minutes)}:${seconds}` : `${minutes}:${seconds}`
}

export type DigitLayout = 'ss' | 'm:ss' | 'mm:ss'

/**
 * Digit layout for a whole phase, picked from its length rather than from the time
 * left, so the numbers never change size or shift partway through a countdown.
 */
export function digitLayout(phaseMs: number): DigitLayout {
  const sec = Math.ceil(phaseMs / 1000)
  if (sec < 60) return 'ss'
  return sec < 600 ? 'm:ss' : 'mm:ss'
}

export function formatDigits(seconds: number, layout: DigitLayout): string {
  if (layout === 'ss') return pad(seconds)
  const minutes = Math.floor(seconds / 60)
  return `${layout === 'mm:ss' ? pad(minutes) : minutes}:${pad(seconds % 60)}`
}

/** Reads "90" as 90 seconds and "1:30" as a minute and a half. Null if it is neither. */
export function parseDuration(text: string): number | null {
  const match = /^(?:(\d{1,3}):)?(\d{1,4})$/.exec(text.trim())
  if (!match) return null
  return Number(match[1] ?? 0) * 60 + Number(match[2])
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}
