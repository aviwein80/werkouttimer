import { applyConfig, buildPhases, QUICK_PICKS, totalSeconds, type WorkoutSettings } from '../engine/workout.ts'
import { formatClock } from '../lib/format.ts'
import { ModeBar } from './ModeBar.tsx'
import { ModeFields } from './ModeFields.tsx'
import { CHIP, PRIMARY } from './styles.ts'
import { WorkoutStrip } from './WorkoutStrip.tsx'

const HEADER_BUTTON = 'h-12 px-2.5 text-base font-medium text-muted transition-colors hover:text-ink active:text-ink'

interface Props {
  settings: WorkoutSettings
  onChange: (settings: WorkoutSettings) => void
  onStart: () => void
  onOpenPresets: () => void
  onOpenSettings: () => void
}

export function SetupScreen({ settings, onChange, onStart, onOpenPresets, onOpenSettings }: Props) {
  const phases = buildPhases(settings)

  return (
    <div className="safe-area mx-auto flex min-h-dvh max-w-xl flex-col side:max-w-5xl">
      <header className="flex h-12 items-center justify-between">
        <h1 className="text-base font-semibold">Workout Timer</h1>
        <div className="-mr-2.5 flex">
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
          <div role="group" aria-label="Quick picks" className="scroll-row mt-3 gap-2 py-1">
            {QUICK_PICKS.map(({ label, config }) => {
              const applied = applyConfig(settings, config)
              return (
                <button
                  key={label}
                  type="button"
                  aria-pressed={JSON.stringify(applied) === JSON.stringify(settings)}
                  onClick={() => onChange(applied)}
                  className={`${CHIP} shrink-0 px-4 short:px-2.5 short:text-sm`}
                >
                  {label}
                </button>
              )
            })}
          </div>
          <ModeBar mode={settings.mode} onChange={(mode) => onChange({ ...settings, mode })} />
        </div>

        <div className="mt-3 flex flex-1 flex-col justify-center roomy:my-10 side:col-start-2 side:row-span-2 side:row-start-1 side:my-0">
          <ModeFields settings={settings} onChange={onChange} />
        </div>

        <div className="sticky bottom-0 -mx-5 -mb-(--safe-bottom) bg-ground px-5 pt-4 pb-(--safe-bottom) side:static side:m-0 side:p-0 side:pt-3 roomy:pt-8">
          {phases.length > 1 && (
            <div className="mb-4">
              <WorkoutStrip phases={phases} />
              <p className="mt-2 text-base text-muted">
                Total <span className="font-semibold text-ink">{formatClock(totalSeconds(phases))}</span>
              </p>
            </div>
          )}
          <button type="button" onClick={onStart} className={`${PRIMARY} h-18 w-full text-2xl roomy:h-20`}>
            Start
          </button>
        </div>
      </main>
    </div>
  )
}
