import { useState, type ReactNode } from 'react'
import type { TimerView } from '../engine/timer.ts'
import type { Mode } from '../engine/workout.ts'
import { formatDigits } from '../lib/format.ts'
import { workoutStore } from '../lib/workoutStore.ts'
import { HoldButton } from './HoldButton.tsx'
import { LockIcon } from './icons.tsx'
import { PRIMARY, SECONDARY } from './styles.ts'

/** Rows stack above the thumb on phones, and sit side by side as one bar on desktops. */
const ROWS = 'flex flex-col gap-3 deck:flex-row'
const ROW = 'grid gap-3 deck:flex-1'
const SMALL = `${SECONDARY} h-14 text-base deck:h-20 deck:text-xl`
// On short screens the three-button row wraps, with Restart alone at the bottom, away from Skip.
const WRAPPING_RESTART = `${SMALL} short:order-last short:col-span-2`

/** How long the done screen ignores taps: one meant for Pause must not land on Repeat. */
const SETTLE_MS = 700

interface Props {
  mode: Mode
  countsRounds: boolean
  view: TimerView
  locked: boolean
  onRestart: () => void
}

export function RunControls({ mode, countsRounds, view, locked, onRestart }: Props) {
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
  const restart = (className: string) => (
    <button type="button" onClick={onRestart} className={className}>
      Restart
    </button>
  )

  return (
    <div className="relative">
      <div inert={locked} className={`${ROWS} ${locked ? 'invisible' : ''}`}>
        {mode === 'rest' && (
          <div className={`${ROW} grid-cols-2`}>
            <AdjustButton deltaSec={-15}>-15s</AdjustButton>
            <AdjustButton deltaSec={15}>+15s</AdjustButton>
          </div>
        )}
        {counting && <RoundCounter count={view.count} primary={mode === 'amrap'} />}

        {stopwatch ? (
          <>
            <div className={`${ROW} grid-cols-2`}>
              {pause(`${SECONDARY} h-20 text-xl`)}
              <button type="button" onClick={() => workoutStore.finish()} className={`${PRIMARY} h-20 text-xl`}>
                Finish
              </button>
            </div>
            <div className={`${ROW} grid-cols-2`}>
              {restart(SMALL)}
              {lock}
            </div>
          </>
        ) : (
          <>
            {pause(`${counting ? `${SECONDARY} h-16 text-xl` : `${PRIMARY} h-20 text-2xl`} deck:h-20 deck:flex-1`)}
            <div className={`${ROW} grid-cols-[1fr_3.5rem_1fr] deck:grid-cols-[1fr_5rem_1fr] short:grid-cols-2`}>
              {restart(WRAPPING_RESTART)}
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
          className={`${SECONDARY} absolute! inset-x-0 bottom-0 h-20 text-xl deck:mx-auto deck:max-w-xl`}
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
}

export function DoneControls({ mode, countsRounds, view, restSec }: DoneProps) {
  // The buttons are drawn at once and only their taps are held back. Hiding them until an
  // animation had run left the screen blank wherever the browser stalled that animation.
  const [shownAt] = useState(() => performance.now())
  const settled = (act: () => void) => () => {
    if (performance.now() - shownAt >= SETTLE_MS) act()
  }

  return (
    <div className={ROWS}>
      {/* Stays exactly where it was, so a round that beats the buzzer can still be counted. */}
      {countsRounds && <RoundCounter count={view.count} primary={false} />}
      <button
        type="button"
        onClick={settled(() => workoutStore.restart())}
        className={`${PRIMARY} deck:h-20 deck:flex-1 deck:text-2xl ${countsRounds ? 'h-16 text-2xl' : 'h-24 text-3xl short:text-2xl'}`}
      >
        Repeat{mode === 'rest' && ` ${formatDigits(restSec, 'm:ss')}`}
      </button>
      <div className={`${ROW} ${view.canUndoFinish ? 'grid-cols-2 short:grid-cols-1' : ''}`}>
        {view.canUndoFinish && (
          <button type="button" onClick={settled(() => workoutStore.undoFinish())} className={SMALL}>
            Keep going
          </button>
        )}
        <button type="button" onClick={settled(() => workoutStore.exit())} className={SMALL}>
          Back to setup
        </button>
      </div>
    </div>
  )
}

function RoundCounter({ count, primary }: { count: number; primary: boolean }) {
  return (
    <div className={`${ROW} grid-cols-[4.5rem_1fr]`}>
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

function AdjustButton({ deltaSec, children }: { deltaSec: number; children: ReactNode }) {
  return (
    <button type="button" onClick={() => workoutStore.adjust(deltaSec)} className={`${SECONDARY} h-16 text-xl deck:h-20`}>
      {children}
    </button>
  )
}
