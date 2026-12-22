import { OPEN_ENDED_MS, type PhaseKind, type TimerView } from '../engine/timer.ts'
import type { Mode } from '../engine/workout.ts'
import { digitLayout, formatDigits, type DigitLayout } from '../lib/format.ts'

export interface RunDisplay {
  /** Small line at the top: where you are in the workout. */
  title: string
  heading: string
  digits: string
  layout: DigitLayout
  /** Line under the digits. */
  footnote: string
  /** Set on 3, 2 and 1, when the digits pulse. It alternates, so that each one is a new beat. */
  beat?: 'odd' | 'even'
}

const PHASE_LABEL: Record<PhaseKind, string> = { prep: 'Get ready', work: 'Work', rest: 'Rest' }

/** Every word and number on the running and done screens, for all seven modes. */
export function runDisplay(mode: Mode, view: TimerView): RunDisplay {
  return view.status === 'done' ? doneDisplay(mode, view) : activeDisplay(mode, view)
}

function activeDisplay(mode: Mode, view: TimerView): RunDisplay {
  const { phase, seconds, elapsedSeconds } = view
  const beat: RunDisplay['beat'] = seconds >= 1 && seconds <= 3 ? (seconds % 2 ? 'odd' : 'even') : undefined
  const base = { title: title(mode, view), heading: PHASE_LABEL[phase.kind], beat }

  if (mode === 'forTime' && phase.kind === 'work') {
    const open = phase.durationMs === OPEN_ENDED_MS
    // With no cap to size it by, leave room for minutes from the start.
    const layout = open ? digitLayout(Math.max(600, elapsedSeconds) * 1000) : digitLayout(phase.durationMs)
    return {
      ...base,
      digits: formatDigits(elapsedSeconds, layout),
      layout,
      footnote: open ? '' : `Time cap ${clock(phase.durationMs / 1000)}`,
    }
  }
  const layout = digitLayout(phase.durationMs)
  return { ...base, digits: formatDigits(seconds, layout), layout, footnote: nextLabel(mode, view) }
}

function doneDisplay(mode: Mode, view: TimerView): RunDisplay {
  const { count, elapsedSeconds, totalRounds } = view
  switch (mode) {
    case 'amrap':
      return {
        title: title(mode, view),
        heading: 'Done',
        digits: String(count),
        layout: count > 99 ? 'm:ss' : 'ss',
        footnote: `${count === 1 ? 'round' : 'rounds'} completed in ${clock(elapsedSeconds)}`,
      }
    case 'forTime': {
      const layout = digitLayout(Math.max(60, elapsedSeconds) * 1000)
      return {
        title: title(mode, view),
        heading: view.canUndoFinish ? 'Finished' : 'Time cap',
        digits: formatDigits(elapsedSeconds, layout),
        layout,
        footnote: '',
      }
    }
    case 'rest':
      return { title: title(mode, view), heading: "Time's up", digits: '0:00', layout: 'm:ss', footnote: '' }
    default:
      return {
        title: `${totalRounds} ${totalRounds === 1 ? 'round' : 'rounds'}`,
        heading: 'Done',
        digits: '0:00',
        layout: 'm:ss',
        footnote: '',
      }
  }
}

function title(mode: Mode, view: TimerView): string {
  if (mode === 'rest') return 'Rest timer'
  if (mode === 'forTime') return 'For Time'
  if (mode === 'amrap') return `AMRAP ${clock((view.next ?? view.phase).durationMs / 1000)}`
  return `Round ${view.round} / ${view.totalRounds}`
}

function nextLabel(mode: Mode, { phase, next }: TimerView): string {
  if (!next) return mode === 'rest' || mode === 'amrap' ? '' : 'Next: Finish'
  // Back to back work, as in EMOM: the round number says more than "Work" again.
  if (phase.kind === 'work' && next.kind === 'work') return `Next: Round ${next.round}`
  if (next.durationMs === OPEN_ENDED_MS) return `Next: ${PHASE_LABEL[next.kind]}`
  return `Next: ${PHASE_LABEL[next.kind]} ${clock(next.durationMs / 1000)}`
}

function clock(sec: number): string {
  return formatDigits(sec, 'm:ss')
}
