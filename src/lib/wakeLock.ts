/**
 * Keeps the screen on while enabled. The browser drops the lock whenever the page is
 * hidden, so it is requested again each time the page comes back. Does nothing, quietly,
 * where it is unsupported or refused (low battery mode, for example).
 */
export class ScreenWakeLock {
  #enabled = false
  #pending = false
  #sentinel: WakeLockSentinel | null = null

  set(enabled: boolean): void {
    this.#enabled = enabled
    if (enabled) void this.refresh()
    else this.#release()
  }

  async refresh(): Promise<void> {
    const held = this.#sentinel !== null && !this.#sentinel.released
    if (!this.#enabled || held || this.#pending) return
    if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return

    this.#pending = true
    try {
      this.#sentinel = await navigator.wakeLock.request('screen')
    } catch {
      this.#sentinel = null
    } finally {
      this.#pending = false
    }
    // Paused or finished while the request was in flight.
    if (!this.#enabled) this.#release()
  }

  #release(): void {
    this.#sentinel?.release().catch(() => {})
    this.#sentinel = null
  }
}
