import type { ReactNode } from 'react'
import type { TimerView } from '../engine/timer.ts'
import type { Mode } from '../engine/workout.ts'
import { formatDigits } from '../lib/format.ts'
import { workoutStore } from '../lib/workoutStore.ts'
import { HoldButton } from './HoldButton.tsx'
import { LockIcon } from './icons.tsx'
import { PRIMARY, SECONDARY } from './styles.ts'

const SMALL = `${SECONDARY} h-14 text-base`
// On short screens the three-button row wraps, with Reset alone at the bottom, away from Skip.
const WRAPPING_RESET = `${SMALL} short:order-last short:col-span-2`

interface Props {
  mode: Mode
  countsRounds: boolean
  view: TimerView
  locked: boolean
}

export function RunControls({ mode, countsRounds, view, locked }: Props) {
  const paused = view.status === 'paused'
  // Mode-specific buttons only make sense once the get-ready countdown is over.
  const started = view.phase.kind !== 'prep'
  const stopwatch = mode === 'forTime' && started
  const counting = countsRounds && started

  const pause = (className: string) => (
    <button type="button" onClick={() => workoutStore.togglePause()} className={className}>
      {paused ? 'Resume' : 'Pause'}
    </button>
  )
  const lock = (
    <button type="button" aria-label="Lock screen" onClick={() => workoutStore.setLocked(true)} className={SMALL}>
      <LockIcon />
    </button>
  )

  return (
    <div className="relative">
      <div inert={locked} className={`flex flex-col gap-3 ${locked ? 'invisible' : ''}`}>
        {mode === 'rest' && (
          <div className="grid grid-cols-2 gap-3">
            <AdjustButton deltaSec={-15}>-15s</AdjustButton>
            <AdjustButton deltaSec={15}>+15s</AdjustButton>
          </div>
        )}
        {counting && <RoundCounter count={view.count} primary={mode === 'amrap'} />}

        {stopwatch ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              {pause(`${SECONDARY} h-20 text-xl`)}
              <button type="button" onClick={() => workoutStore.finish()} className={`${PRIMARY} h-20 text-xl`}>
                Finish
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <ResetButton paused={paused} className={SMALL} />
              {lock}
            </div>
          </>
        ) : (
          <>
            {counting ? pause(`${SECONDARY} h-16 text-xl`) : pause(`${PRIMARY} h-20 text-2xl`)}
            {/* Fixed columns, so nothing moves under a thumb when Reset changes its label. */}
            <div className="grid grid-cols-[1fr_3.5rem_1fr] gap-3 short:grid-cols-2">
              <ResetButton paused={paused} className={WRAPPING_RESET} />
              {lock}
              {mode === 'amrap' && started ? (
                <button type="button" onClick={() => workoutStore.finish()} className={SMALL}>
                  Finish
                </button>
              ) : (
                <button type="button" onClick={() => workoutStore.skip()} className={SMALL}>
                  Skip
                </button>
              )}
            </div>
          </>
        )}
      </div>
      {locked && (
        <HoldButton
          onHold={() => workoutStore.setLocked(false)}
          className={`${SECONDARY} absolute! inset-x-0 bottom-0 h-20 text-xl`}
        >
          Hold to unlock
        </HoldButton>
      )}
    </div>
  )
}

interface DoneProps {
  mode: Mode
  countsRounds: boolean
  view: TimerView
  restSec: number
  onRepeat: () => void
}

export function DoneControls({ mode, countsRounds, view, restSec, onRepeat }: DoneProps) {
  return (
    <div className="flex flex-col gap-3">
      {/* Stays exactly where it was, so a round that beats the buzzer can still be counted. */}
      {countsRounds && <RoundCounter count={view.count} primary={false} />}
      {/* Held back briefly: a tap meant for Pause must not land on Repeat and lose the result. */}
      <div className="settle flex flex-col gap-3">
        <button
          type="button"
          onClick={onRepeat}
          className={`${PRIMARY} w-full ${countsRounds ? 'h-16 text-2xl' : 'h-24 text-3xl short:text-2xl'}`}
        >
          Repeat{mode === 'rest' && ` ${formatDigits(restSec, 'm:ss')}`}
        </button>
        <div className={`grid gap-3 ${view.canUndoFinish ? 'grid-cols-2 short:grid-cols-1' : ''}`}>
          {view.canUndoFinish && (
            <button type="button" onClick={() => workoutStore.undoFinish()} className={SMALL}>
              Keep going
            </button>
          )}
          <button type="button" onClick={() => workoutStore.reset()} className={SMALL}>
            Back to setup
          </button>
        </div>
      </div>
    </div>
  )
}

function RoundCounter({ count, primary }: { count: number; primary: boolean }) {
  return (
    <div className="grid grid-cols-[4.5rem_1fr] gap-3">
      <button
        type="button"
        aria-label="Take back a round"
        aria-disabled={count === 0}
        onClick={() => workoutStore.countRound(-1)}
        className={`${SECONDARY} h-20 text-xl`}
      >
        -1
      </button>
      <button
        type="button"
        onClick={() => workoutStore.countRound(1)}
        className={`${primary ? PRIMARY : SECONDARY} h-20 text-2xl`}
      >
        +1 round
      </button>
    </div>
  )
}

function ResetButton({ paused, className }: { paused: boolean; className: string }) {
  return paused ? (
    <button type="button" onClick={() => workoutStore.reset()} className={className}>
      Reset
    </button>
  ) : (
    <HoldButton onHold={() => workoutStore.reset()} className={className}>
      Hold to reset
    </HoldButton>
  )
}

function AdjustButton({ deltaSec, children }: { deltaSec: number; children: ReactNode }) {
  return (
    <button type="button" onClick={() => workoutStore.adjust(deltaSec)} className={`${SECONDARY} h-16 text-xl`}>
      {children}
    </button>
  )
}
