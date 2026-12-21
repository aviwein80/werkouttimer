import { describe, expect, it } from 'vitest'
import { digitLayout, formatClock, formatDigits, parseDuration } from './format.ts'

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
    expect(formatDigits(65, 'mm:ss')).toBe('01:05')
  })

  it('reads typed durations as seconds or m:ss', () => {
    expect(['90', '120', '1:30', ' 45 ', '0:05'].map((t) => parseDuration(t))).toEqual([90, 120, 90, 45, 5])
    expect(['', 'abc', '1:', ':30', '-5'].map((t) => parseDuration(t))).toEqual([null, null, null, null, null])
  })
  it('reads plain numbers as minutes for time caps', () => {
    expect(['12', '12:30'].map((t) => parseDuration(t, 60))).toEqual([720, 750])
  })
})
