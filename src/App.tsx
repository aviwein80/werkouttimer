import { useEffect, useState, useSyncExternalStore } from 'react'
import { PresetsSheet } from './components/PresetsSheet.tsx'
import { RunScreen } from './components/RunScreen.tsx'
import { SettingsSheet } from './components/SettingsSheet.tsx'
import { SetupScreen } from './components/SetupScreen.tsx'
import { addPreset, deletePreset, renamePreset, type Preset } from './engine/presets.ts'
import { applyConfig, type WorkoutSettings } from './engine/workout.ts'
import { useTheme } from './hooks/useTheme.ts'
import {
  keepStorage,
  loadPreferences,
  loadPresets,
  loadSettings,
  savePreferences,
  savePresets,
  saveSettings,
  type Preferences,
} from './lib/storage.ts'
import { workoutStore } from './lib/workoutStore.ts'

export function App() {
  const [theme, setTheme] = useTheme()
  const [settings, setSettings] = useState(loadSettings)
  const [preferences, setPreferences] = useState(loadPreferences)
  const [presets, setPresets] = useState(loadPresets)
  const [sheet, setSheet] = useState<'presets' | 'settings' | null>(null)
  const snapshot = useSyncExternalStore(workoutStore.subscribe, workoutStore.getSnapshot)
  const active = snapshot.view !== null

  useEffect(() => workoutStore.connect(), [])

  // Installed to the home screen, so worth keeping. In a plain tab it waits for a saved preset.
  useEffect(() => {
    if (matchMedia('(display-mode: standalone)').matches) keepStorage()
  }, [])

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
  const updatePreferences = (next: Preferences) => {
    setPreferences(next)
    savePreferences(next)
    workoutStore.setPreferences(next)
  }
  const updatePresets = (next: Preset[]) => {
    setPresets(next)
    savePresets(next)
    keepStorage()
  }
  const start = () => workoutStore.start(settings)
  const closeSheet = () => setSheet(null)

  if (snapshot.view) {
    return (
      <RunScreen
        snapshot={snapshot}
        view={snapshot.view}
        flash={preferences.flash}
        restSec={settings.rest.restSec}
        onRepeat={start}
      />
    )
  }
  return (
    <>
      <SetupScreen
        settings={settings}
        onChange={updateSettings}
        onStart={start}
        onOpenPresets={() => setSheet('presets')}
        onOpenSettings={() => setSheet('settings')}
      />
      <PresetsSheet
        open={sheet === 'presets'}
        onClose={closeSheet}
        presets={presets}
        settings={settings}
        onSave={(name) => updatePresets(addPreset(presets, settings, name, `preset-${Date.now()}`))}
        onLoad={(preset) => {
          updateSettings(applyConfig(settings, preset.config))
          closeSheet()
        }}
        onRename={(id, name) => updatePresets(renamePreset(presets, id, name))}
        onDelete={(id) => updatePresets(deletePreset(presets, id))}
      />
      <SettingsSheet
        open={sheet === 'settings'}
        onClose={closeSheet}
        preferences={preferences}
        onChange={updatePreferences}
        onTestSound={() => workoutStore.testSound()}
        theme={theme}
        onThemeChange={setTheme}
      />
    </>
  )
}
