import { buildPhases, totalSeconds, type WorkoutSettings } from '../engine/workout.ts'
import { formatClock } from '../lib/format.ts'
import { ModeBar } from './ModeBar.tsx'
import { ModeFields } from './ModeFields.tsx'
import { ACCENT } from './styles.ts'
import { WorkoutStrip } from './WorkoutStrip.tsx'

const HEADER_BUTTON =
  'press h-12 px-2.5 max-[389px]:px-2 text-[0.9375rem] font-semibold text-muted hover:text-ink active:text-ink'

interface Props {
  settings: WorkoutSettings
  onChange: (settings: WorkoutSettings) => void
  onStart: () => void
  onOpenHistory: () => void
  onOpenPresets: () => void
  onOpenSettings: () => void
}

export function SetupScreen({ settings, onChange, onStart, onOpenHistory, onOpenPresets, onOpenSettings }: Props) {
  const phases = buildPhases(settings)

  return (
    <div className="safe-area relative mx-auto flex min-h-dvh max-w-xl flex-col side:max-w-5xl">
      <header className="flex h-12 items-center justify-between">
        <h1 className="text-base font-semibold max-[359px]:sr-only">Workout Timer</h1>
        {/* The glass is drawn a little shorter than the buttons, which stay a full 48px tall. */}
        <div className="relative flex px-1.5 max-[389px]:px-0.5">
          <div className="glass absolute inset-x-0 inset-y-1 -z-1 rounded-full" />
          <button type="button" onClick={onOpenHistory} className={HEADER_BUTTON}>
            History
          </button>
          <button type="button" onClick={onOpenPresets} className={HEADER_BUTTON}>
            Presets
          </button>
          <button type="button" onClick={onOpenSettings} className={HEADER_BUTTON}>
            Settings
          </button>
        </div>
      </header>

      <main className="flex flex-1 flex-col side:grid side:grid-cols-2 side:grid-rows-[1fr_auto] side:gap-x-10 roomy:my-auto roomy:min-h-104 roomy:flex-none roomy:side:gap-x-20">
        <div className="min-w-0">
          <ModeBar mode={settings.mode} onChange={(mode) => onChange({ ...settings, mode })} />
        </div>

        <div className="mt-3 flex flex-1 flex-col justify-center roomy:my-10 side:col-start-2 side:row-span-2 side:row-start-1 side:my-0">
          <ModeFields settings={settings} onChange={onChange} />
        </div>

        <div className="sticky bottom-0 -mx-5 -mb-(--safe-bottom) bg-ground px-5 pt-4 side:bg-transparent pb-(--safe-bottom) side:static side:m-0 side:p-0 side:pt-3 roomy:pt-8">
          {phases.length > 1 && (
            <div className="mb-4">
              <WorkoutStrip phases={phases} />
              <p className="surface mt-3 w-fit rounded-full px-3.5 py-0.5 text-sm font-medium text-muted short:mt-2">
                Total <span className="ml-1 text-lg font-bold text-ink">{formatClock(totalSeconds(phases))}</span>
              </p>
            </div>
          )}
          <button type="button" onClick={onStart} className={`${ACCENT} h-18 w-full text-2xl roomy:h-20`}>
            Start
          </button>
        </div>
      </main>
    </div>
  )
}
