import { describe, expect, it } from 'vitest'
import { parsePresets } from '../lib/storage.ts'
import { addPreset, deletePreset, describeConfig, presetInUse, renamePreset, STARTER_PRESETS } from './presets.ts'
import { applyConfig, DEFAULT_SETTINGS, MODES, type WorkoutSettings } from './workout.ts'

const stored = (value: unknown) => JSON.parse(JSON.stringify(value)) as unknown
const emom: WorkoutSettings = { ...DEFAULT_SETTINGS, mode: 'emom', emom: { everySec: 90, rounds: 12 } }

describe('preset library', () => {
  it('saves the current mode and settings, newest first', () => {
    const list = addPreset(STARTER_PRESETS, emom, '  Leg   day ', 'a')
    expect(list).toHaveLength(STARTER_PRESETS.length + 1)
    expect(list[0]).toEqual({ id: 'a', name: 'Leg day', config: { mode: 'emom', settings: { everySec: 90, rounds: 12 } } })
  })

  it('names a preset itself when the name is left blank', () => {
    expect(addPreset([], emom, ' ', 'a')[0]!.name).toBe('EMOM 1:30 × 12')
  })

  it('renames and deletes only the one asked for', () => {
    const list = addPreset(addPreset([], emom, 'One', '1'), DEFAULT_SETTINGS, 'Two', '2')
    expect(renamePreset(list, '1', 'Uno').map((p) => p.name)).toEqual(['Two', 'Uno'])
    expect(renamePreset(list, '1', '  ').map((p) => p.name)).toEqual(['Two', 'One'])
    expect(deletePreset(list, '2').map((p) => p.name)).toEqual(['One'])
  })

  it.each(MODES.map((m) => m.value))('%s: loads back exactly what was saved', (mode) => {
    const mine: WorkoutSettings = {
      mode,
      intervals: { workSec: 35, restSec: 25, rounds: 6, skipFinalRest: false },
      tabata: { workSec: 25, restSec: 5, rounds: 4, skipFinalRest: true },
      rest: { restSec: 75 },
      emom: { everySec: 135, rounds: 5 },
      amrap: { capSec: 840 },
      forTime: { hasCap: true, capSec: 1500, countRounds: true },
      boxing: { workSec: 120, restSec: 30, rounds: 6, bell: false },
    }
    const [saved] = parsePresets(stored(addPreset([], mine, 'Mine', 'x')))
    const loaded = applyConfig(DEFAULT_SETTINGS, saved!.config)
    expect(loaded.mode).toBe(mode)
    expect(loaded[mode]).toEqual(mine[mode])
  })
})

describe('preset in use', () => {
  const tabata = STARTER_PRESETS[0]!
  const loaded = applyConfig(DEFAULT_SETTINGS, tabata.config)

  it('is the one last loaded, until the setup is changed', () => {
    expect(presetInUse(STARTER_PRESETS, tabata.id, loaded)).toBe(tabata)
    expect(presetInUse(STARTER_PRESETS, tabata.id, { ...loaded, tabata: { ...loaded.tabata, rounds: 9 } })).toBeNull()
    expect(presetInUse(STARTER_PRESETS, tabata.id, { ...loaded, mode: 'rest' })).toBeNull()
  })

  it('is nothing when none was loaded, or it has been deleted', () => {
    expect(presetInUse(STARTER_PRESETS, null, loaded)).toBeNull()
    expect(presetInUse(deletePreset(STARTER_PRESETS, tabata.id), tabata.id, loaded)).toBeNull()
  })
})

describe('stored presets', () => {
  it('gives starters on the first visit only', () => {
    expect(parsePresets(null)).toBe(STARTER_PRESETS)
    expect(parsePresets([])).toEqual([])
  })

  it('drops damaged entries and repairs bad values', () => {
    const good = { id: 'g', name: 'Good', config: { mode: 'boxing', settings: { workSec: 1e9, rounds: 'x' } } }
    const list = parsePresets([null, 'x', { id: 1 }, { id: 'a', name: 'A', config: { mode: 'yoga' } }, good])
    expect(list).toEqual([
      { id: 'g', name: 'Good', config: { mode: 'boxing', settings: { workSec: 600, restSec: 60, rounds: 3, bell: true } } },
    ])
  })

  it('describes every starter in plain words', () => {
    expect(STARTER_PRESETS.map((p) => describeConfig(p.config))).toEqual([
      '0:20 work, 0:10 rest, 8 rounds',
      '0:40 work, 0:20 rest, 10 rounds',
      'Every 1:00, 10 rounds',
      '12:00 on the clock',
      '3:00 work, 1:00 rest, 3 rounds',
      '1:30 rest',
    ])
  })

  it('says "no rest" rather than a rest of 0:00', () => {
    const settings = { workSec: 40, restSec: 0, rounds: 5, skipFinalRest: true }
    expect(describeConfig({ mode: 'intervals', settings })).toBe('0:40 work, no rest, 5 rounds')
  })
})
