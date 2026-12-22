import { useEffect, useState, useSyncExternalStore } from 'react'
import { HistorySheet } from './components/HistorySheet.tsx'
import { PresetsSheet } from './components/PresetsSheet.tsx'
import { RunScreen, type Question } from './components/RunScreen.tsx'
import { SettingsSheet } from './components/SettingsSheet.tsx'
import { SetupScreen } from './components/SetupScreen.tsx'
import { removeEntry, type HistoryEntry } from './engine/history.ts'
import { addPreset, deletePreset, presetInUse, renamePreset, type Preset } from './engine/presets.ts'
import { applyConfig, currentConfig, type WorkoutSettings } from './engine/workout.ts'
import { useBackButton } from './hooks/useBackButton.ts'
import { useTheme } from './hooks/useTheme.ts'
import {
  keepStorage,
  loadHistory,
  loadLastPreset,
  loadPreferences,
  loadPresets,
  loadSettings,
  saveHistory,
  saveLastPreset,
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
  const [lastPreset, setLastPreset] = useState(loadLastPreset)
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [sheet, setSheet] = useState<'history' | 'presets' | 'settings' | null>(null)
  /** Asked over a running workout before leaving or restarting it. */
  const [question, setQuestion] = useState<Question | null>(null)
  const snapshot = useSyncExternalStore(workoutStore.subscribe, workoutStore.getSnapshot)
  const active = snapshot.view !== null
  const running = snapshot.view?.status === 'running'

  useEffect(() => workoutStore.connect(), [])

  // Installed to the home screen, so worth keeping. In a plain tab it waits for a saved preset.
  useEffect(() => {
    if (matchMedia('(display-mode: standalone)').matches) keepStorage()
  }, [])

  // The workout ran out while the question was still open: there is nothing left to ask.
  if (question && !running) setQuestion(null)

  // Space pauses and resumes. It is swallowed during a workout so it can never also
  // press whichever button happens to have focus.
  useEffect(() => {
    if (!active || question) return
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
  }, [active, question])

  // Leaving is safe once the clock has stopped. While it runs, ask first.
  useBackButton(active, () => {
    const { view, locked } = workoutStore.getSnapshot()
    if (locked) return
    if (view?.status !== 'running') workoutStore.exit()
    else setQuestion(question ? null : 'exit')
  })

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
  const updateHistory = (next: HistoryEntry[]) => {
    setHistory(next)
    saveHistory(next)
  }
  const rememberPreset = (id: string | null) => {
    setLastPreset(id)
    saveLastPreset(id)
  }
  const closeSheet = () => setSheet(null)

  if (snapshot.view) {
    return (
      <RunScreen
        snapshot={snapshot}
        view={snapshot.view}
        flash={preferences.flash}
        restSec={settings.rest.restSec}
        question={question}
        onAsk={setQuestion}
      />
    )
  }
  return (
    // The mode sets the accent colour, for the sheets as well.
    <div data-mode={settings.mode} className="relative isolate">
      <div className="mode-glow" />
      <SetupScreen
        settings={settings}
        onChange={updateSettings}
        onStart={() =>
          workoutStore.start(currentConfig(settings), presetInUse(presets, lastPreset, settings)?.name ?? null)
        }
        onOpenHistory={() => {
          setHistory(loadHistory())
          setSheet('history')
        }}
        onOpenPresets={() => setSheet('presets')}
        onOpenSettings={() => setSheet('settings')}
      />
      <HistorySheet
        open={sheet === 'history'}
        onClose={closeSheet}
        history={history}
        onRunAgain={(entry) => {
          updateSettings(applyConfig(settings, entry.config))
          rememberPreset(presets.find((p) => p.name === entry.presetName)?.id ?? null)
          closeSheet()
        }}
        onDelete={(id) => updateHistory(removeEntry(history, id))}
        onClear={() => updateHistory([])}
      />
      <PresetsSheet
        open={sheet === 'presets'}
        onClose={closeSheet}
        presets={presets}
        settings={settings}
        onSave={(name) => {
          const id = `preset-${Date.now()}`
          updatePresets(addPreset(presets, settings, name, id))
          rememberPreset(id)
        }}
        onLoad={(preset) => {
          updateSettings(applyConfig(settings, preset.config))
          rememberPreset(preset.id)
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
    </div>
  )
}
