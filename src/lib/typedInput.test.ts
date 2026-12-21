import { describe, expect, it } from 'vitest'
import { CAP_RANGE, REST_RANGE, ROUNDS_RANGE, WORK_RANGE } from '../engine/workout.ts'
import { parseDuration, readTyped } from './typedInput.ts'

describe('typed durations', () => {
  it('reads whole seconds or m:ss', () => {
    expect(['90', '120', '1:30', '0:05', '1:5', '12:00'].map((t) => parseDuration(t))).toEqual([90, 120, 90, 5, 65, 720])
  })

  it('reads plain numbers as minutes for time caps', () => {
    expect(['12', '12:30'].map((t) => parseDuration(t, 60))).toEqual([720, 750])
  })

  it('refuses anything else instead of guessing', () => {
    const bad = ['1.75', '1,5', '2.', '.5', '-5', 'abc', '1:', ':30', '1:75', '1:300', '1:2:3', '9 0']
    expect(bad.filter((t) => parseDuration(t) !== null)).toEqual([])
  })
})

describe('typing into a field', () => {
  it('uses what was typed when it fits, spaces aside', () => {
    expect(readTyped('90', 'seconds', WORK_RANGE)).toEqual({ value: 90, note: null })
    expect(readTyped(' 1:30 ', 'seconds', WORK_RANGE)).toEqual({ value: 90, note: null })
    expect(readTyped('0', 'seconds', REST_RANGE)).toEqual({ value: 0, note: null })
    expect(readTyped('25', 'count', ROUNDS_RANGE)).toEqual({ value: 25, note: null })
  })

  it('never turns a decimal into a different number', () => {
    expect(readTyped('1.75', 'seconds', WORK_RANGE)).toEqual({ value: null, note: 'Whole seconds or m:ss' })
    expect(readTyped('7.5', 'minutes', CAP_RANGE)).toEqual({ value: null, note: 'Whole minutes or m:ss' })
    expect(readTyped('2.5', 'count', ROUNDS_RANGE)).toEqual({ value: null, note: 'Whole numbers only' })
    expect(readTyped('1:30', 'count', ROUNDS_RANGE).value).toBeNull()
  })

  it('says so when it has to hold a value to the limits', () => {
    expect(readTyped('0', 'seconds', WORK_RANGE)).toEqual({ value: 5, note: 'Minimum 0:05' })
    expect(readTyped('99999999', 'seconds', WORK_RANGE)).toEqual({ value: 3600, note: 'Maximum 60:00' })
    expect(readTyped('0', 'count', ROUNDS_RANGE)).toEqual({ value: 1, note: 'Minimum 1' })
    expect(readTyped('500', 'count', ROUNDS_RANGE)).toEqual({ value: 99, note: 'Maximum 99' })
  })

  it('has nothing to say about an empty field', () => {
    expect(readTyped('  ', 'seconds', WORK_RANGE)).toEqual({ value: null, note: null })
  })
})
