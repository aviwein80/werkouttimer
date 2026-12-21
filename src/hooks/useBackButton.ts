import { useEffect, useRef } from 'react'
import { workoutStore } from '../lib/workoutStore.ts'

/** How many of our own history entries are under the current page: 0 on the setup screen. */
const depth = () => (history.state as { workout?: number } | null)?.workout ?? 0
const push = () => history.pushState({ workout: depth() + 1 }, '')
const workoutActive = () => workoutStore.getSnapshot().view !== null

/**
 * Gives an active workout its own entry in the browser history, so the phone's Back button
 * lands here instead of closing the app. `onBack` decides what Back means; if the workout is
 * still on afterwards, the entry is put back ready for the next press.
 *
 * Safari skips entries that were added without a tap, and the page that added them too. An
 * entry put back after Back is one of those, so the next tap adds a second on top that counts.
 */
export function useBackButton(active: boolean, onBack: () => void) {
  const latest = useRef(onBack)
  useEffect(() => {
    latest.current = onBack
  })
  /** We are stepping back ourselves, after a workout was left with a button. */
  const leaving = useRef(false)

  useEffect(() => {
    const settle = () => {
      if (leaving.current) return
      if (workoutActive() && depth() === 0) push()
      if (!workoutActive() && depth() > 0) {
        leaving.current = true
        history.go(-depth())
      }
    }
    const onPop = () => {
      const ours = leaving.current
      leaving.current = false
      if (!ours && workoutActive()) latest.current()
      settle()
    }
    const onTap = () => {
      if (!leaving.current && workoutActive() && depth() === 1) push()
    }
    settle()
    window.addEventListener('popstate', onPop)
    document.addEventListener('click', onTap, true)
    return () => {
      window.removeEventListener('popstate', onPop)
      document.removeEventListener('click', onTap, true)
    }
  }, [active])
}
