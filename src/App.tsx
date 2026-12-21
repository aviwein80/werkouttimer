import { useEffect, useState, useSyncExternalStore } from 'react'
import { RunScreen } from './components/RunScreen.tsx'
import { SetupScreen } from './components/SetupScreen.tsx'
import { buildPhases, totalSeconds, type WorkoutSettings } from './engine/workout.ts'
import { useTheme } from './hooks/useTheme.ts'
import { loadSettings, saveSettings } from './lib/storage.ts'
import { workoutStore } from './lib/workoutStore.ts'

export function App() {
  const [theme, setTheme] = useTheme()
  const [settings, setSettings] = useState(loadSettings)
  const snapshot = useSyncExternalStore(workoutStore.subscribe, workoutStore.getSnapshot)
  const active = snapshot.view !== null

  useEffect(() => workoutStore.connect(), [])

  // Space pauses and resumes. It is swallowed during a workout so it can never also
  // press whichever button happens to have focus.
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return
      const { view, locked } = workoutStore.getSnapshot()
      if (!view || view.status === 'done') return
      e.preventDefault()
      if (e.type === 'keydown' && !e.repeat && !locked) workoutStore.togglePause()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
    }
  }, [active])

  const updateSettings = (next: WorkoutSettings) => {
    setSettings(next)
    saveSettings(next)
  }
  const start = () => workoutStore.start(buildPhases(settings))

  if (!snapshot.view) {
    return (
      <SetupScreen
        settings={settings}
        onChange={updateSettings}
        onStart={start}
        theme={theme}
        onThemeChange={setTheme}
      />
    )
  }
  return (
    <RunScreen
      snapshot={snapshot}
      view={snapshot.view}
      repeatSec={totalSeconds(buildPhases(settings))}
      onRepeat={start}
    />
  )
}
