import { describe, expect, it } from 'vitest'
import { digitLayout, formatClock, formatDigits, formatWhen } from './format.ts'

describe('format', () => {
  it('formats durations', () => {
    expect([0, 45, 60, 95, 600, 3725].map(formatClock)).toEqual([
      '0:00', '0:45', '1:00', '1:35', '10:00', '1:02:05',
    ])
  })

  it('keeps one digit layout for a whole phase', () => {
    expect(digitLayout(20_000)).toBe('ss')
    expect(digitLayout(60_000)).toBe('m:ss')
    expect(digitLayout(600_000)).toBe('mm:ss')
    expect(digitLayout(6_000_000)).toBe('mmm:ss')
    expect(formatDigits(9, 'ss')).toBe('09')
    expect(formatDigits(9, 'm:ss')).toBe('0:09')
    expect(formatDigits(65, 'mm:ss')).toBe('1:05')
    expect(formatDigits(754, 'mm:ss')).toBe('12:34')
  })

  it('says when in everyday words', () => {
    const now = new Date(2026, 5, 10, 9, 0).getTime()
    const at = (...parts: [number, number, number, number, number]) => formatWhen(new Date(...parts).getTime(), now)
    expect(at(2026, 5, 10, 0, 5)).toMatch(/^Today, /)
    expect(at(2026, 5, 9, 23, 55)).toMatch(/^Yesterday, /)
    expect(at(2026, 5, 1, 18, 30)).not.toMatch(/day, .*2026/)
    expect(at(2025, 11, 31, 18, 30)).toMatch(/2025/)
  })
})
