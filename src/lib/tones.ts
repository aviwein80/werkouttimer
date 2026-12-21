import type { CueKind } from '../engine/cues.ts'
import type { SoundPack } from './storage.ts'

export interface Note {
  /** Pitch, or the centre of the band for noise. */
  hz: number
  /** Seconds after the cue begins. */
  at: number
  length: number
  gain: number
  wave: OscillatorType | 'noise'
}

export type Tone = Note[]

const note = (hz: number, at: number, length: number, gain: number, wave: Note['wave'] = 'sine'): Note => ({
  hz,
  at,
  length,
  gain,
  wave,
})

/** Struck metal: overtones that do not line up neatly, with the high ones dying first. */
const BELL_PARTIALS = [
  [1, 1, 1],
  [2.01, 0.6, 0.7],
  [2.76, 0.5, 0.5],
  [4.07, 0.3, 0.3],
  [5.4, 0.22, 0.18],
] as const
const strike = (at: number, length: number, gain = 0.5): Tone => [
  ...BELL_PARTIALS.map(([ratio, level, decay]) => note(740 * ratio, at, length * decay, gain * level)),
  note(3000, at, 0.02, gain * 0.8, 'noise'),
]

/** Two blocks of wood slapped together: a burst of noise with a dry knock under it. */
const clack = (at: number): Tone => [note(2300, at, 0.05, 1.4, 'noise'), note(1150, at, 0.035, 0.5, 'square')]
const clacker: Tone = [...clack(0), ...clack(0.13), ...clack(0.26)]

/** Soft mallet: a pure note with a quiet octave above. */
const mallet = (hz: number, at: number, length: number, gain = 0.6): Tone => [
  note(hz, at, length, gain),
  note(hz * 2, at, length * 0.5, gain * 0.25),
  note(hz * 3, at, length * 0.2, gain * 0.08),
]

// Pitched around 700-1600 Hz, where phone speakers are loudest and music leaves room.
const BEEPS: Record<CueKind, Tone> = {
  tick: [note(1000, 0, 0.09, 0.7)],
  prep: [note(784, 0, 0.14, 0.5)],
  // Rising and bright: go.
  work: [note(880, 0, 0.14, 1, 'triangle'), note(1319, 0.13, 0.45, 1, 'triangle')],
  // Falling and rounder: ease off.
  rest: [note(1047, 0, 0.16, 0.9), note(698, 0.15, 0.5, 0.9)],
  halfway: [note(1175, 0, 0.1, 0.8), note(1175, 0.17, 0.1, 0.8)],
  warning: clacker,
  complete: [
    note(784, 0, 0.3, 0.8, 'triangle'),
    note(988, 0.16, 0.3, 0.8, 'triangle'),
    note(1175, 0.32, 0.3, 0.8, 'triangle'),
    note(1568, 0.48, 1.1, 0.9, 'triangle'),
  ],
}

const BELL: Record<CueKind, Tone> = {
  ...BEEPS,
  prep: strike(0, 0.5, 0.25),
  // One ring to start, three to stop, as at ringside.
  work: strike(0, 2),
  rest: [...strike(0, 0.7), ...strike(0.28, 0.7), ...strike(0.56, 1.8)],
  complete: [...strike(0, 0.9), ...strike(0.4, 0.9), ...strike(0.8, 0.9), ...strike(1.2, 2.8)],
}

const CHIME: Record<CueKind, Tone> = {
  tick: mallet(1047, 0, 0.18, 0.35),
  prep: mallet(784, 0, 0.5, 0.35),
  work: [...mallet(784, 0, 0.6), ...mallet(1175, 0.16, 1.1)],
  rest: [...mallet(1175, 0, 0.6), ...mallet(784, 0.16, 1.2)],
  halfway: [...mallet(988, 0, 0.4, 0.5), ...mallet(988, 0.24, 0.5, 0.5)],
  warning: [0, 0.16, 0.32].flatMap((at) => mallet(1319, at, 0.25, 0.5)),
  complete: [
    ...mallet(784, 0, 0.8),
    ...mallet(988, 0.2, 0.8),
    ...mallet(1175, 0.4, 0.8),
    ...mallet(1568, 0.6, 2),
  ],
}

export const TONES: Record<Exclude<SoundPack, 'mute'>, Record<CueKind, Tone>> = {
  beeps: BEEPS,
  bell: BELL,
  chime: CHIME,
}
