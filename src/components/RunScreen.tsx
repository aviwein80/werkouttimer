import { useEffect, useRef, useState } from 'react'
import type { TimerView } from '../engine/timer.ts'
import { workoutStore, type WorkoutSnapshot } from '../lib/workoutStore.ts'
import { ConfirmDialog } from './ConfirmDialog.tsx'
import { CloseIcon, SoundOffIcon } from './icons.tsx'
import { DoneControls, RunControls } from './RunControls.tsx'
import { runDisplay } from './runDisplay.ts'
import { SECONDARY } from './styles.ts'

/** What to confirm before a running workout is given up. */
export type Question = 'exit' | 'restart'

const QUESTIONS: Record<Question, { title: string; note: string; confirmLabel: string; act: () => void }> = {
  exit: {
    title: 'End workout?',
    note: 'The clock is still running.',
    confirmLabel: 'End & Exit',
    act: () => workoutStore.exit(),
  },
  restart: {
    title: 'Restart workout?',
    note: 'It starts over from the beginning.',
    confirmLabel: 'Restart',
    act: () => workoutStore.restart(),
  },
}

interface Props {
  snapshot: WorkoutSnapshot
  view: TimerView
  /** Pulse the whole screen on phase changes. */
  flash: boolean
  /** Shown on the rest timer's Repeat button. */
  restSec: number
  question: Question | null
  onAsk: (question: Question | null) => void
}

export function RunScreen({ snapshot, view, flash, restSec, question, onAsk }: Props) {
  const { mode, countsRounds, locked, sound, pulse } = snapshot
  const done = view.status === 'done'
  const { title, heading, digits, layout, footnote, beat } = runDisplay(mode, view)
  const fill = useRef<HTMLDivElement>(null)

  // Follows the wall clock every frame, so the fill and digits are right even after a stall.
  useEffect(() => {
    let frame = 0
    const draw = () => {
      workoutStore.sync()
      if (fill.current) fill.current.style.transform = `translateY(${(1 - workoutStore.fraction()) * 100}%)`
      frame = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [])

  /** A paused workout is already stopped, so it can be left or restarted without asking. */
  const giveUp = (what: Question) => (view.status === 'running' ? onAsk(what) : QUESTIONS[what].act())

  // An AMRAP's result is its round count, which then takes the place of the clock.
  const showCount = countsRounds && view.phase.kind === 'work' && !(done && mode === 'amrap')
  // Kept while the dialog closes, so its words do not vanish first.
  const asked = QUESTIONS[question ?? 'exit']

  return (
    <>
      <div data-phase={done ? 'done' : view.phase.kind} className="fixed inset-0 overflow-hidden bg-ground text-ink">
        {/* Full and still when done; otherwise its position is set every frame above. */}
        <div
          key={done ? 'done' : 'active'}
          ref={done ? undefined : fill}
          className={`phase-fill absolute inset-0 transition-opacity ${done ? '' : 'phase-edge'} ${view.status === 'paused' ? 'opacity-45' : ''}`}
        />
        {flash && pulse > 0 && <Pulse key={pulse} />}
        {done && (
          <>
            <div className="done-ring" />
            <div className="done-ring" />
          </>
        )}

        <p className="sr-only" aria-live="assertive">
          {heading}, {title}
        </p>

        <main className="safe-area relative mx-auto grid h-full max-w-7xl grid-rows-[auto_1fr_auto] side:grid-cols-[1fr_20rem] side:grid-rows-1 side:gap-x-10 deck:grid-cols-1 deck:grid-rows-[1fr_auto] deck:gap-y-6 short:grid-cols-[1fr_14rem] short:gap-x-6">
          <div className="contents side:flex side:min-h-0 side:min-w-0 side:flex-col">
            <div className="flex h-12 items-center gap-4 text-xl font-semibold">
              {!done && (
                <button
                  type="button"
                  onClick={() => giveUp('exit')}
                  className={`${SECONDARY} h-12 grid-flow-col gap-1.5 pr-4 pl-3 text-lg ${locked ? 'invisible' : ''}`}
                >
                  <CloseIcon />
                  Exit
                </button>
              )}
              <span>{title}</span>
            </div>

            <div className="flex min-h-0 min-w-0 flex-col pt-3 pb-6 side:flex-1 side:pb-0 short:pt-1">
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
              <div className="digits-stage my-4 flex min-h-0 flex-1 items-center deck:justify-center short:my-2">
                <div className="digits" data-layout={layout} data-beat={beat} role="timer">
                  {digits}
                </div>
              </div>
              {/* The sound notice has room of its own here, so it can never cover the workout. */}
              <div className="flex h-9 items-center justify-between gap-2 text-xl font-medium whitespace-nowrap max-[359px]:text-lg deck:justify-center deck:gap-6 deck:text-2xl short:text-lg">
                <p>{footnote}</p>
                {sound === 'off' && view.status === 'running' && <SoundOffNotice />}
              </div>
            </div>
          </div>

          <div className="mx-auto w-full max-w-xl side:self-end deck:max-w-none">
            {done ? (
              // A new key re-arms the guard when the undo button goes and its neighbour moves over.
              <DoneControls key={String(view.canUndoFinish)} {...{ mode, countsRounds, view, restSec }} />
            ) : (
              <RunControls {...{ mode, countsRounds, view, locked }} onRestart={() => giveUp('restart')} />
            )}
          </div>
        </main>
      </div>

      {/* Outside the phase, so it keeps the plain colours of the theme. */}
      <ConfirmDialog
        open={question !== null}
        title={asked.title}
        note={asked.note}
        confirmLabel={asked.confirmLabel}
        cancelLabel="Keep going"
        onConfirm={() => {
          onAsk(null)
          asked.act()
        }}
        onCancel={() => onAsk(null)}
      />
    </>
  )
}

/** One flash of the phase colour. Taken away by a timer, so a stalled animation cannot leave it on screen. */
function Pulse() {
  const [over, setOver] = useState(false)
  useEffect(() => {
    const timeout = setTimeout(() => setOver(true), 1200)
    return () => clearTimeout(timeout)
  }, [])
  return over ? null : <div className="phase-pulse pointer-events-none absolute inset-0" />
}

/** After a reload the browser needs a tap before it allows sound. Any tap, anywhere, will do. */
function SoundOffNotice() {
  // Sound takes a moment to start, so hold back before saying it is off.
  const [late, setLate] = useState(false)
  useEffect(() => {
    const timeout = setTimeout(() => setLate(true), 900)
    return () => clearTimeout(timeout)
  }, [])
  if (!late) return null
  return (
    <p role="status" className="flex h-9 items-center gap-1.5 rounded-full bg-ink px-3.5 text-base font-semibold text-ground">
      <span className="max-[359px]:hidden">
        <SoundOffIcon />
      </span>
      Tap for sound
    </p>
  )
}
