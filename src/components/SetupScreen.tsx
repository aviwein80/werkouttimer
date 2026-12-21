import {
  buildPhases,
  PREP_SEC,
  PRESETS,
  REST_CHOICES_SEC,
  REST_RANGE,
  REST_TIMER_RANGE,
  ROUNDS_RANGE,
  totalSeconds,
  WORK_RANGE,
  type IntervalSettings,
  type Mode,
  type WorkoutSettings,
} from '../engine/workout.ts'
import { formatClock } from '../lib/format.ts'
import type { ThemeChoice } from '../lib/storage.ts'
import { Stepper } from './Stepper.tsx'
import { Switch } from './Switch.tsx'
import { ThemeToggle } from './ThemeToggle.tsx'
import { WorkoutStrip } from './WorkoutStrip.tsx'

const MODES: { value: Mode; label: string }[] = [
  { value: 'intervals', label: 'Intervals' },
  { value: 'tabata', label: 'Tabata' },
  { value: 'rest', label: 'Rest' },
]

const CHIP =
  'h-12 shrink-0 rounded-full border border-line px-4 text-base font-medium transition-colors ' +
  'aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-ground short:px-2.5 short:text-sm'

interface Props {
  settings: WorkoutSettings
  onChange: (settings: WorkoutSettings) => void
  onStart: () => void
  theme: ThemeChoice
  onThemeChange: (theme: ThemeChoice) => void
}

export function SetupScreen({ settings, onChange, onStart, theme, onThemeChange }: Props) {
  const { mode } = settings
  const phases = buildPhases(settings)

  return (
    <div className="safe-area mx-auto flex min-h-dvh max-w-xl flex-col side:max-w-5xl">
      <header className="flex h-12 items-center justify-between">
        <h1 className="text-base font-semibold">Workout Timer</h1>
        <ThemeToggle theme={theme} onChange={onThemeChange} />
      </header>

      <main className="flex flex-1 flex-col side:grid side:grid-cols-2 side:grid-rows-[1fr_auto] side:gap-x-10 roomy:my-auto roomy:min-h-104 roomy:flex-none roomy:side:gap-x-20">
        <div>
          <div role="group" aria-label="Presets" className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 py-1 [scrollbar-width:none] side:mx-0 side:flex-wrap side:overflow-visible side:px-0">
            {PRESETS.map((preset) => {
              const applied = preset.apply(settings)
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={JSON.stringify(applied) === JSON.stringify(settings)}
                  onClick={() => onChange(applied)}
                  className={CHIP}
                >
                  {preset.label}
                </button>
              )
            })}
          </div>

          <div role="group" aria-label="Mode" className="mt-5 flex gap-5 roomy:mt-8 roomy:gap-7 short:mt-3 short:gap-4">
            {MODES.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                aria-pressed={mode === value}
                onClick={() => onChange({ ...settings, mode: value })}
                className="condensed h-14 text-[min(2.5rem,11vw)] font-bold text-muted/75 transition-colors aria-pressed:text-ink roomy:text-6xl short:text-4xl"
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 flex flex-1 flex-col justify-center roomy:my-10 side:col-start-2 side:row-span-2 side:row-start-1 side:my-0">
          {mode === 'rest' ? (
            <RestFields
              value={settings.rest}
              onChange={(rest) => onChange({ ...settings, rest })}
            />
          ) : (
            <IntervalFields
              value={settings[mode]}
              onChange={(next) => onChange({ ...settings, [mode]: next })}
            />
          )}
        </div>

        <div className="sticky bottom-0 -mx-5 -mb-(--safe-bottom) bg-ground px-5 pt-4 pb-(--safe-bottom) side:static side:m-0 side:p-0 side:pt-3">
          {mode !== 'rest' && (
            <div className="mb-4">
              <WorkoutStrip phases={phases} />
              <p className="mt-2 text-base text-muted">
                Total <span className="font-semibold text-ink">{formatClock(totalSeconds(phases))}</span>
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={onStart}
            className="h-18 w-full rounded-2xl bg-ink text-2xl font-bold text-ground transition-transform active:scale-98 roomy:h-20"
          >
            Start
          </button>
        </div>
      </main>
    </div>
  )
}

function IntervalFields({
  value,
  onChange,
}: {
  value: IntervalSettings
  onChange: (value: IntervalSettings) => void
}) {
  const set = (change: Partial<IntervalSettings>) => onChange({ ...value, ...change })
  return (
    <>
      <div className="flex flex-col gap-3 roomy:gap-5 short:gap-1">
        <Stepper label="Work" unit="time" value={value.workSec} range={WORK_RANGE} onChange={(workSec) => set({ workSec })} />
        <Stepper label="Rest" unit="time" value={value.restSec} range={REST_RANGE} onChange={(restSec) => set({ restSec })} />
        <Stepper label="Rounds" unit="count" value={value.rounds} range={ROUNDS_RANGE} onChange={(rounds) => set({ rounds })} />
      </div>
      <div className="mt-4 roomy:mt-8 short:mt-1">
        <Switch label="Skip the final rest" checked={value.skipFinalRest} onChange={(skipFinalRest) => set({ skipFinalRest })} />
        <Switch label={`${PREP_SEC} seconds to get ready`} checked={value.prep} onChange={(prep) => set({ prep })} />
      </div>
    </>
  )
}

function RestFields({
  value,
  onChange,
}: {
  value: WorkoutSettings['rest']
  onChange: (value: WorkoutSettings['rest']) => void
}) {
  return (
    <>
      <Stepper label="Rest" unit="time" large value={value.restSec} range={REST_TIMER_RANGE} onChange={(restSec) => onChange({ ...value, restSec })} />
      <div role="group" aria-label="Rest length" className="mt-6 grid grid-cols-4 gap-2 short:mt-2">
        {REST_CHOICES_SEC.map((sec) => (
          <button
            key={sec}
            type="button"
            aria-pressed={value.restSec === sec}
            onClick={() => onChange({ ...value, restSec: sec })}
            className={`${CHIP} px-0`}
          >
            {sec}s
          </button>
        ))}
      </div>
      <div className="mt-6 short:mt-2">
        <Switch label={`${PREP_SEC} seconds to get ready`} checked={value.prep} onChange={(prep) => onChange({ ...value, prep })} />
      </div>
    </>
  )
}
