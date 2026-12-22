import type { ReactNode } from 'react'
import {
  BOXING_REST_RANGE,
  BOXING_ROUNDS_RANGE,
  BOXING_WORK_RANGE,
  CAP_CHOICES_SEC,
  CAP_RANGE,
  EVERY_CHOICES_SEC,
  EVERY_RANGE,
  REST_CHOICES_SEC,
  REST_RANGE,
  REST_TIMER_RANGE,
  ROUNDS_RANGE,
  WORK_RANGE,
  type Mode,
  type ModeSettings,
  type WorkoutSettings,
} from '../engine/workout.ts'
import { formatDigits } from '../lib/format.ts'
import { ChoiceGroup } from './ChoiceGroup.tsx'
import { Stepper } from './Stepper.tsx'
import { Switch } from './Switch.tsx'

const choices = (values: number[], label: (sec: number) => string) =>
  values.map((value) => ({ value, label: label(value) }))
const REST_CHOICES = choices(REST_CHOICES_SEC, (sec) => `${sec}s`)
const EVERY_CHOICES = choices(EVERY_CHOICES_SEC, (sec) => formatDigits(sec, 'm:ss'))
const CAP_CHOICES = choices(CAP_CHOICES_SEC, (sec) => `${sec / 60} min`)

interface Props {
  settings: WorkoutSettings
  onChange: (settings: WorkoutSettings) => void
}

/** The controls for whichever mode is chosen. */
export function ModeFields({ settings, onChange }: Props) {
  /** Change some of one mode's settings. */
  const set = <M extends Mode>(mode: M, change: Partial<ModeSettings[M]>) =>
    onChange({ ...settings, [mode]: { ...settings[mode], ...change } })

  const { mode } = settings
  switch (mode) {
    case 'intervals':
    case 'tabata': {
      const s = settings[mode]
      return (
        <>
          <Rows>
            <Stepper label="Work" unit="seconds" value={s.workSec} range={WORK_RANGE} onChange={(workSec) => set(mode, { workSec })} />
            <Stepper label="Rest" unit="seconds" value={s.restSec} range={REST_RANGE} onChange={(restSec) => set(mode, { restSec })} />
            <Stepper label="Rounds" unit="count" value={s.rounds} range={ROUNDS_RANGE} onChange={(rounds) => set(mode, { rounds })} />
          </Rows>
          <Switches>
            <Switch label="Skip the final rest" checked={s.skipFinalRest} onChange={(skipFinalRest) => set(mode, { skipFinalRest })} />
          </Switches>
        </>
      )
    }
    case 'boxing': {
      const s = settings.boxing
      return (
        <>
          <Rows>
            <Stepper label="Work" unit="seconds" value={s.workSec} range={BOXING_WORK_RANGE} onChange={(workSec) => set(mode, { workSec })} />
            <Stepper label="Rest" unit="seconds" value={s.restSec} range={BOXING_REST_RANGE} onChange={(restSec) => set(mode, { restSec })} />
            <Stepper label="Rounds" unit="count" value={s.rounds} range={BOXING_ROUNDS_RANGE} onChange={(rounds) => set(mode, { rounds })} />
          </Rows>
          <Switches>
            <Switch label="Boxing bell" checked={s.bell} onChange={(bell) => set(mode, { bell })} />
          </Switches>
        </>
      )
    }
    case 'emom': {
      const s = settings.emom
      return (
        <Rows>
          <Stepper label="Every" unit="seconds" value={s.everySec} range={EVERY_RANGE} onChange={(everySec) => set(mode, { everySec })} />
          <ChoiceGroup label="Interval length" options={EVERY_CHOICES} value={s.everySec} onChange={(everySec) => set(mode, { everySec })} />
          <Stepper label="Rounds" unit="count" value={s.rounds} range={ROUNDS_RANGE} onChange={(rounds) => set(mode, { rounds })} />
        </Rows>
      )
    }
    case 'amrap': {
      const { capSec } = settings.amrap
      return (
        <>
          <Stepper large label="Time cap" unit="minutes" value={capSec} range={CAP_RANGE} onChange={(sec) => set(mode, { capSec: sec })} />
          <BelowLarge>
            <ChoiceGroup label="Time cap" options={CAP_CHOICES} value={capSec} onChange={(sec) => set(mode, { capSec: sec })} />
          </BelowLarge>
        </>
      )
    }
    case 'forTime': {
      const s = settings.forTime
      return (
        <>
          {s.hasCap ? (
            <Stepper large label="Time cap" unit="minutes" value={s.capSec} range={CAP_RANGE} onChange={(capSec) => set(mode, { capSec })} />
          ) : (
            <p className="surface flex h-36.5 items-center justify-center text-center text-lg text-muted short:h-28.5">
              Counts up until you tap Finish.
            </p>
          )}
          <Switches>
            <Switch label="Stop at a time cap" checked={s.hasCap} onChange={(hasCap) => set(mode, { hasCap })} />
            <Switch label="Count rounds" checked={s.countRounds} onChange={(countRounds) => set(mode, { countRounds })} />
          </Switches>
        </>
      )
    }
    case 'rest': {
      const { restSec } = settings.rest
      return (
        <>
          <Stepper large label="Rest" unit="seconds" value={restSec} range={REST_TIMER_RANGE} onChange={(sec) => set(mode, { restSec: sec })} />
          <BelowLarge>
            <ChoiceGroup label="Rest length" options={REST_CHOICES} value={restSec} onChange={(sec) => set(mode, { restSec: sec })} />
          </BelowLarge>
        </>
      )
    }
  }
}

const Rows = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-col gap-2.5 roomy:gap-4 short:gap-1.5">{children}</div>
)
const Switches = ({ children }: { children: ReactNode }) => (
  <div className="surface mt-2.5 divide-y divide-line px-3.5 py-1 roomy:mt-4 roomy:py-2 short:mt-1.5 short:py-0">{children}</div>
)
const BelowLarge = ({ children }: { children: ReactNode }) => <div className="mt-6 short:mt-4">{children}</div>
