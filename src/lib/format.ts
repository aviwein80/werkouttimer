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

/** Minutes never get a leading zero: a stopwatch reads 0:02 however large its layout is. */
export function formatDigits(seconds: number, layout: DigitLayout): string {
  return layout === 'ss' ? pad(seconds) : `${Math.floor(seconds / 60)}:${pad(seconds % 60)}`
}

/** "Today, 5:42 PM", "Yesterday, 7:05 AM", "Mon, Dec 14, 6:30 PM". The year only when it differs. */
export function formatWhen(at: number, now = Date.now()): string {
  const date = new Date(at)
  const today = new Date(now)
  const yesterday = new Date(now)
  yesterday.setDate(today.getDate() - 1)
  const time = date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  if (date.toDateString() === today.toDateString()) return `Today, ${time}`
  if (date.toDateString() === yesterday.toDateString()) return `Yesterday, ${time}`
  const sameYear = date.getFullYear() === today.getFullYear()
  const day = date.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(!sameYear && { year: 'numeric' }),
  })
  return `${day}, ${time}`
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}
