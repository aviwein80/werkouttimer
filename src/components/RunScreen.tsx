import { useEffect, useRef } from 'react'
import type { TimerView } from '../engine/timer.ts'
import { workoutStore, type WorkoutSnapshot } from '../lib/workoutStore.ts'
import { DoneControls, RunControls } from './RunControls.tsx'
import { runDisplay } from './runDisplay.ts'

interface Props {
  snapshot: WorkoutSnapshot
  view: TimerView
  /** Pulse the whole screen on phase changes. */
  flash: boolean
  /** Shown on the rest timer's Repeat button. */
  restSec: number
  onRepeat: () => void
}

export function RunScreen({ snapshot, view, flash, restSec, onRepeat }: Props) {
  const { mode, countsRounds, locked, sound, pulse } = snapshot
  const done = view.status === 'done'
  const { title, heading, digits, layout, footnote } = runDisplay(mode, view)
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

  // An AMRAP's result is its round count, which then takes the place of the clock.
  const showCount = countsRounds && view.phase.kind === 'work' && !(done && mode === 'amrap')

  return (
    <div data-phase={done ? 'done' : view.phase.kind} className="fixed inset-0 overflow-hidden bg-ground">
      {/* Full and still when done; otherwise its height is set every frame above. */}
      <div
        key={done ? 'done' : 'active'}
        ref={done ? undefined : fill}
        className={`phase-fill absolute inset-0 transition-opacity ${view.status === 'paused' ? 'opacity-45' : ''}`}
      />
      {flash && pulse > 0 && <div key={pulse} className="phase-pulse pointer-events-none absolute inset-0" />}

      <p className="sr-only" aria-live="assertive">
        {heading}, {title}
      </p>

      <main className="safe-area relative mx-auto grid h-full max-w-7xl grid-rows-[auto_1fr_auto] side:grid-cols-[1fr_20rem] side:grid-rows-1 side:gap-x-10 short:grid-cols-[1fr_14rem] short:gap-x-6">
        <div className="contents side:flex side:min-h-0 side:min-w-0 side:flex-col">
          <div className="flex h-12 items-center text-xl font-semibold short:h-10">{title}</div>

          <div className="flex min-h-0 min-w-0 flex-col pt-2 pb-6 side:flex-1 side:pb-0 short:pt-0">
            <div className="flex items-baseline gap-3 min-[360px]:gap-4">
              <h2 className="condensed text-6xl font-bold whitespace-nowrap short:text-4xl roomy:text-8xl">{heading}</h2>
              {view.status === 'paused' && <span className="text-xl font-semibold">Paused</span>}
              {showCount && (
                <p className="ml-auto flex items-baseline gap-2">
                  <span className="condensed text-6xl font-bold short:text-4xl roomy:text-8xl">{view.count}</span>
                  {/* The word goes first when space is tight: tiny phones, or a hundred rounds. */}
                  <span className={`text-xl font-semibold ${view.count > 99 ? 'sr-only' : 'max-[359px]:sr-only'}`}>
                    {view.count === 1 ? 'round' : 'rounds'}
                  </span>
                </p>
              )}
            </div>
            <div className="digits-stage my-4 flex min-h-0 flex-1 items-center short:my-3">
              <div className="digits" data-layout={layout} role="timer">
                {digits}
              </div>
            </div>
            <p className="min-h-7 text-xl font-medium short:text-lg">{footnote}</p>
          </div>
        </div>

        <div className="mx-auto w-full max-w-xl side:self-end">
          {done ? (
            <DoneControls {...{ mode, countsRounds, view, restSec, onRepeat }} />
          ) : (
            <RunControls {...{ mode, countsRounds, view, locked }} />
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
