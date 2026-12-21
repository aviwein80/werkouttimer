import { useEffect, useRef, type ReactNode } from 'react'
import type { PhaseKind, TimerView } from '../engine/timer.ts'
import { digitLayout, formatClock, formatDigits } from '../lib/format.ts'
import { workoutStore, type WorkoutSnapshot } from '../lib/workoutStore.ts'
import { HoldButton } from './HoldButton.tsx'
import { LockIcon } from './icons.tsx'

const PHASE_LABEL: Record<PhaseKind, string> = { prep: 'Get ready', work: 'Work', rest: 'Rest' }

const PRIMARY =
  'w-full rounded-2xl bg-ink font-bold text-ground transition-transform active:scale-98'
const SECONDARY =
  'grid h-14 place-items-center rounded-2xl border border-ink/30 text-base font-semibold transition-colors active:bg-ink/10'
// On short screens the row wraps, with Reset alone at the bottom, away from Skip.
const RESET = `${SECONDARY} short:order-last short:col-span-2`

interface Props {
  snapshot: WorkoutSnapshot
  view: TimerView
  /** Length of the workout that Repeat would start, for the rest timer's button. */
  repeatSec: number
  onRepeat: () => void
}

export function RunScreen({ snapshot, view, repeatSec, onRepeat }: Props) {
  const { isRestTimer, locked, sound, pulse } = snapshot
  const done = view.status === 'done'
  const fill = useRef<HTMLDivElement>(null)

  // Follows the wall clock every frame, so the fill and digits are right even after a stall.
  useEffect(() => {
    let frame = 0
    const draw = () => {
      workoutStore.sync()
      if (fill.current) fill.current.style.transform = `scaleY(${workoutStore.fraction()})`
      frame = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [])

  const layout = done ? 'm:ss' : digitLayout(view.phase.durationMs)
  const heading = done ? (isRestTimer ? "Time's up" : 'Done') : PHASE_LABEL[view.phase.kind]
  const rounds = `${view.totalRounds} ${view.totalRounds === 1 ? 'round' : 'rounds'}`

  return (
    <div data-phase={done ? 'done' : view.phase.kind} className="fixed inset-0 overflow-hidden">
      {/* Full and still when done; otherwise its height is set every frame above. */}
      <div
        key={done ? 'done' : 'active'}
        ref={done ? undefined : fill}
        className={`phase-fill absolute inset-0 transition-opacity ${view.status === 'paused' ? 'opacity-45' : ''}`}
      />
      {pulse > 0 && <div key={pulse} className="phase-pulse pointer-events-none absolute inset-0" />}

      <p className="sr-only" aria-live="assertive">
        {heading}
        {!done && !isRestTimer && `, round ${view.round} of ${view.totalRounds}`}
      </p>

      <main className="safe-area relative mx-auto grid h-full max-w-7xl grid-rows-[auto_1fr_auto] side:grid-cols-[1fr_20rem] side:grid-rows-1 side:gap-x-10 short:grid-cols-[1fr_14rem] short:gap-x-6">
        <div className="contents side:flex side:min-h-0 side:min-w-0 side:flex-col">
          <div className="flex h-12 items-center text-xl font-semibold short:h-10">
            {isRestTimer ? 'Rest timer' : done ? rounds : `Round ${view.round} / ${view.totalRounds}`}
          </div>

          <div className="flex min-h-0 flex-col pt-2 pb-6 side:flex-1 side:pb-0 short:pt-0">
            <div className="flex items-baseline gap-4">
              <h2 className="condensed text-6xl font-bold short:text-4xl roomy:text-8xl">{heading}</h2>
              {view.status === 'paused' && <span className="text-xl font-semibold">Paused</span>}
            </div>
            <div className="digits-stage my-4 flex min-h-0 flex-1 items-center short:my-3">
              <div className="digits" data-layout={layout} role="timer">
                {formatDigits(view.seconds, layout)}
              </div>
            </div>
            <p className="min-h-7 text-xl font-medium short:text-lg">{!done && nextLabel(view, isRestTimer)}</p>
          </div>
        </div>

        <div className="mx-auto w-full max-w-xl side:self-end">
          {done ? (
            <div className="flex flex-col gap-3">
              <button type="button" onClick={onRepeat} className={`${PRIMARY} h-24 text-3xl short:text-2xl`}>
                Repeat{isRestTimer && ` ${formatClock(repeatSec)}`}
              </button>
              <button type="button" onClick={() => workoutStore.reset()} className={SECONDARY}>
                Back to setup
              </button>
            </div>
          ) : (
            <Controls view={view} isRestTimer={isRestTimer} locked={locked} />
          )}
        </div>
      </main>

      {sound === 'off' && view.status === 'running' && (
        <p className="appear-late pointer-events-none absolute inset-x-0 top-[calc(env(safe-area-inset-top)+4.5rem)] mx-auto w-fit rounded-full bg-ink px-4 py-2 text-base font-semibold text-ground short:top-3">
          Tap anywhere to turn sound on
        </p>
      )}
    </div>
  )
}

function Controls({ view, isRestTimer, locked }: { view: TimerView; isRestTimer: boolean; locked: boolean }) {
  const paused = view.status === 'paused'
  const canAdjust = isRestTimer && view.phase.kind === 'rest'
  return (
    <div className="relative">
      <div inert={locked} className={`flex flex-col gap-3 ${locked ? 'invisible' : ''}`}>
        {canAdjust && (
          <div className="grid grid-cols-2 gap-3">
            <AdjustButton deltaSec={-15}>-15s</AdjustButton>
            <AdjustButton deltaSec={15}>+15s</AdjustButton>
          </div>
        )}
        <button
          type="button"
          onClick={() => workoutStore.togglePause()}
          className={`${PRIMARY} h-20 text-2xl`}
        >
          {paused ? 'Resume' : 'Pause'}
        </button>
        {/* Fixed columns, so nothing moves under a thumb when Reset changes its label. */}
        <div className="grid grid-cols-[1fr_3.5rem_1fr] gap-3 short:grid-cols-2">
          {paused ? (
            <button type="button" onClick={() => workoutStore.reset()} className={RESET}>
              Reset
            </button>
          ) : (
            <HoldButton onHold={() => workoutStore.reset()} className={RESET}>
              Hold to reset
            </HoldButton>
          )}
          <button type="button" aria-label="Lock screen" onClick={() => workoutStore.setLocked(true)} className={SECONDARY}>
            <LockIcon />
          </button>
          <button type="button" onClick={() => workoutStore.skip()} className={SECONDARY}>
            Skip
          </button>
        </div>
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

function AdjustButton({ deltaSec, children }: { deltaSec: number; children: ReactNode }) {
  return (
    <button type="button" onClick={() => workoutStore.adjust(deltaSec)} className={`${SECONDARY} h-16 text-xl`}>
      {children}
    </button>
  )
}

function nextLabel({ next }: TimerView, isRestTimer: boolean): string {
  if (next) return `Next: ${PHASE_LABEL[next.kind]} ${formatClock(next.durationMs / 1000)}`
  return isRestTimer ? '' : 'Next: Finish'
}
