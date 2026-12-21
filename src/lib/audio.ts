import type { Cue, CueKind } from '../engine/cues.ts'

interface Note {
  hz: number
  /** Seconds after the cue begins. */
  at: number
  length: number
  gain: number
}

interface Tone {
  wave: OscillatorType
  notes: Note[]
}

// Pitched around 700-1600 Hz, where phone speakers are loudest and music leaves room.
const TONES: Record<CueKind, Tone> = {
  tick: { wave: 'sine', notes: [{ hz: 1000, at: 0, length: 0.09, gain: 0.7 }] },
  prep: { wave: 'sine', notes: [{ hz: 784, at: 0, length: 0.14, gain: 0.5 }] },
  // Rising and bright: go.
  work: {
    wave: 'triangle',
    notes: [
      { hz: 880, at: 0, length: 0.14, gain: 1 },
      { hz: 1319, at: 0.13, length: 0.45, gain: 1 },
    ],
  },
  // Falling and rounder: ease off.
  rest: {
    wave: 'sine',
    notes: [
      { hz: 1047, at: 0, length: 0.16, gain: 0.9 },
      { hz: 698, at: 0.15, length: 0.5, gain: 0.9 },
    ],
  },
  complete: {
    wave: 'triangle',
    notes: [
      { hz: 784, at: 0, length: 0.3, gain: 0.8 },
      { hz: 988, at: 0.16, length: 0.3, gain: 0.8 },
      { hz: 1175, at: 0.32, length: 0.3, gain: 0.8 },
      { hz: 1568, at: 0.48, length: 1.1, gain: 0.9 },
    ],
  },
}

/** How far the two clocks may slip apart before cues are booked again. */
const MAX_SLIP_SEC = 0.05

export type SoundStatus = 'on' | 'off' | 'unsupported'

/**
 * Plays cues with Web Audio. Cues are booked ahead on the audio clock rather than
 * fired from a timer, then re-checked against the engine every time it syncs.
 */
export class CuePlayer {
  #ctx: AudioContext | null = null
  #output: AudioNode | null = null
  #booked = new Map<string, { at: number; stop: () => void }>()
  /** Wall-clock seconds minus audio-clock seconds when the current cues were booked. */
  #offset = 0
  #onStatusChange: () => void

  constructor(onStatusChange: () => void) {
    this.#onStatusChange = onStatusChange
  }

  get status(): SoundStatus {
    if (typeof AudioContext === 'undefined') return 'unsupported'
    return this.#ctx?.state === 'running' ? 'on' : 'off'
  }

  /**
   * iOS only allows sound if this runs synchronously inside a tap or key handler.
   * Never call it after an await.
   */
  unlock(): void {
    if (typeof AudioContext === 'undefined') return
    // "ambient" mixes with Spotify or Apple Music instead of pausing them.
    const session = (navigator as { audioSession?: { type: string } }).audioSession
    if (session) session.type = 'ambient'

    if (!this.#ctx) {
      const ctx = new AudioContext()
      const limiter = ctx.createDynamicsCompressor()
      limiter.connect(ctx.destination)
      ctx.onstatechange = () => {
        // The audio clock stops while suspended, so anything booked on it is now wrong.
        if (ctx.state !== 'running') this.cancelAll()
        this.#onStatusChange()
      }
      this.#ctx = ctx
      this.#output = limiter
    }
    this.resume()

    const silence = this.#ctx.createBufferSource()
    silence.buffer = this.#ctx.createBuffer(1, 1, this.#ctx.sampleRate)
    silence.connect(this.#ctx.destination)
    silence.start()
  }

  /** Wake a context the system suspended (screen lock, phone call). */
  resume(): void {
    if (this.#ctx && this.#ctx.state !== 'running') this.#ctx.resume().catch(() => {})
  }

  playNow(kind: CueKind): void {
    if (this.#ctx) this.#play(kind, this.#ctx.currentTime)
  }

  /** Make the booked cues match `cues`: drop the ones that no longer apply, add the new ones. */
  schedule(cues: Cue[], now: number): void {
    const ctx = this.#ctx
    if (!ctx || ctx.state !== 'running') return

    const offset = now / 1000 - ctx.currentTime
    if (Math.abs(offset - this.#offset) > MAX_SLIP_SEC) {
      this.cancelAll()
      this.#offset = offset
    }

    const wanted = new Set(cues.map(cueKey))
    for (const [key, cue] of this.#booked) {
      if (cue.at <= now) this.#booked.delete(key) // already sounding, let it ring
      else if (!wanted.has(key)) {
        cue.stop()
        this.#booked.delete(key)
      }
    }
    for (const cue of cues) {
      const key = cueKey(cue)
      if (this.#booked.has(key)) continue
      const startsAt = Math.max(ctx.currentTime, cue.at / 1000 - this.#offset)
      this.#booked.set(key, { at: cue.at, stop: this.#play(cue.kind, startsAt) })
    }
  }

  cancelAll(): void {
    for (const cue of this.#booked.values()) cue.stop()
    this.#booked.clear()
  }

  #play(kind: CueKind, startsAt: number): () => void {
    const ctx = this.#ctx!
    const { wave, notes } = TONES[kind]
    const oscillators = notes.map((note) => {
      const osc = ctx.createOscillator()
      const envelope = ctx.createGain()
      const from = startsAt + note.at
      osc.type = wave
      osc.frequency.value = note.hz
      envelope.gain.setValueAtTime(0, from)
      envelope.gain.linearRampToValueAtTime(note.gain, from + 0.006)
      envelope.gain.exponentialRampToValueAtTime(0.001, from + note.length)
      osc.connect(envelope).connect(this.#output!)
      osc.start(from)
      osc.stop(from + note.length + 0.02)
      osc.onended = () => envelope.disconnect()
      return osc
    })
    return () => oscillators.forEach((osc) => osc.stop())
  }
}

function cueKey(cue: Cue): string {
  return `${cue.kind}@${cue.at}`
}
