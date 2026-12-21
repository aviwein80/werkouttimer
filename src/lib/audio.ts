import type { Cue, CueKind } from '../engine/cues.ts'
import type { SoundPack } from './storage.ts'
import { TONES } from './tones.ts'

/** How far the two clocks may slip apart before cues are booked again. */
const MAX_SLIP_SEC = 0.05

export type SoundStatus = 'on' | 'off' | 'muted' | 'unsupported'

export interface SoundConfig {
  pack: SoundPack
  /** 0 to 100. */
  volume: number
  /** Override the iPhone silent switch. */
  loud: boolean
}

/**
 * Plays cues with Web Audio. Cues are booked ahead on the audio clock rather than
 * fired from a timer, then re-checked against the engine every time it syncs.
 */
export class CuePlayer {
  #ctx: AudioContext | null = null
  #master: GainNode | null = null
  #noise: AudioBuffer | null = null
  #config: SoundConfig = { pack: 'beeps', volume: 100, loud: false }
  #booked = new Map<string, { at: number; stop: () => void }>()
  /** Wall-clock seconds minus audio-clock seconds when the current cues were booked. */
  #offset = 0
  #onStatusChange: () => void

  constructor(onStatusChange: () => void) {
    this.#onStatusChange = onStatusChange
  }

  get status(): SoundStatus {
    if (typeof AudioContext === 'undefined') return 'unsupported'
    if (this.#config.pack === 'mute') return 'muted'
    return this.#ctx?.state === 'running' ? 'on' : 'off'
  }

  configure(config: SoundConfig): void {
    // Cues already booked were built from the old pack.
    if (config.pack !== this.#config.pack) this.cancelAll()
    this.#config = config
    this.#applyConfig()
  }

  /**
   * iOS only allows sound if this runs synchronously inside a tap or key handler.
   * Never call it after an await.
   */
  unlock(): void {
    if (typeof AudioContext === 'undefined' || this.#config.pack === 'mute') return
    if (!this.#ctx) {
      const ctx = new AudioContext()
      const master = ctx.createGain()
      const limiter = ctx.createDynamicsCompressor()
      // The limiter comes last, so overlapping notes are tamed at any volume.
      master.connect(limiter).connect(ctx.destination)
      ctx.onstatechange = () => {
        // The audio clock stops while suspended, so anything booked on it is now wrong.
        if (ctx.state !== 'running') this.cancelAll()
        this.#onStatusChange()
      }
      this.#ctx = ctx
      this.#master = master
      this.#noise = whiteNoise(ctx)
    }
    this.#applyConfig()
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

  /** Play a cue straight away, or `delaySec` from now. */
  playNow(kind: CueKind, delaySec = 0): void {
    if (this.#ctx) this.#play(kind, this.#ctx.currentTime + delaySec)
  }

  /** Make the booked cues match `cues`: drop the ones that no longer apply, add the new ones. */
  schedule(cues: Cue[], now: number): void {
    const ctx = this.#ctx
    if (!ctx || ctx.state !== 'running' || this.#config.pack === 'mute') return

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

  #applyConfig(): void {
    // "ambient" mixes with Spotify or Apple Music and obeys the silent switch. "playback"
    // ignores the switch, but takes over from other audio.
    const session = (navigator as { audioSession?: { type: string } }).audioSession
    const type = this.#config.loud ? 'playback' : 'ambient'
    if (session && session.type !== type) session.type = type
    // Squared, because loudness is heard on a curve: this makes 50 sound about half as loud.
    if (this.#master) this.#master.gain.value = (this.#config.volume / 100) ** 2
  }

  #play(kind: CueKind, startsAt: number): () => void {
    const { pack } = this.#config
    if (pack === 'mute') return () => {}
    const ctx = this.#ctx!
    const sources = TONES[pack][kind].map((note) => {
      const from = startsAt + note.at
      const envelope = ctx.createGain()
      envelope.gain.setValueAtTime(0, from)
      envelope.gain.linearRampToValueAtTime(note.gain, from + 0.006)
      envelope.gain.exponentialRampToValueAtTime(0.001, from + note.length)
      envelope.connect(this.#master!)

      const source = note.wave === 'noise' ? this.#noiseSource(note.hz, envelope) : ctx.createOscillator()
      if (source instanceof OscillatorNode) {
        source.type = note.wave as OscillatorType
        source.frequency.value = note.hz
        source.connect(envelope)
      }
      source.start(from)
      source.stop(from + note.length + 0.02)
      source.onended = () => envelope.disconnect()
      return source
    })
    return () => sources.forEach((source) => source.stop())
  }

  #noiseSource(hz: number, output: AudioNode): AudioBufferSourceNode {
    const source = this.#ctx!.createBufferSource()
    source.buffer = this.#noise
    const band = this.#ctx!.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = hz
    band.Q.value = 1.2
    source.connect(band).connect(output)
    return source
  }
}

function whiteNoise(ctx: AudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, ctx.sampleRate / 5, ctx.sampleRate)
  const samples = buffer.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  return buffer
}

function cueKey(cue: Cue): string {
  return `${cue.kind}@${cue.at}`
}
