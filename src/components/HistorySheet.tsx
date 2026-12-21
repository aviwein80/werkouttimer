import { useState } from 'react'
import { entryResult, entryTitle, type HistoryEntry } from '../engine/history.ts'
import { MODE_LABEL } from '../engine/workout.ts'
import { formatWhen } from '../lib/format.ts'
import { ConfirmDialog } from './ConfirmDialog.tsx'
import { TrashIcon } from './icons.tsx'
import { Sheet } from './Sheet.tsx'
import { SECONDARY } from './styles.ts'

interface Props {
  open: boolean
  onClose: () => void
  /** Newest first. */
  history: HistoryEntry[]
  onRunAgain: (entry: HistoryEntry) => void
  onDelete: (id: string) => void
  onClear: () => void
}

export function HistorySheet({ open, onClose, history, onRunAgain, onDelete, onClear }: Props) {
  const [clearing, setClearing] = useState(false)

  return (
    <>
      <Sheet title="History" open={open} onClose={onClose}>
        {history.length === 0 ? (
          <p className="text-base text-muted">
            No workouts yet. Finished ones are saved here by themselves, and so is anything you stop after 30 seconds.
          </p>
        ) : (
          <>
            <ul className="border-t border-line">
              {history.map((entry) => (
                <Row key={entry.id} entry={entry} onRunAgain={onRunAgain} onDelete={onDelete} />
              ))}
            </ul>
            <button type="button" onClick={() => setClearing(true)} className={`${SECONDARY} mt-6 h-12 w-full text-base`}>
              Clear history
            </button>
          </>
        )}
      </Sheet>
      <ConfirmDialog
        open={clearing}
        title="Clear history?"
        note="Every saved workout is deleted. Your presets stay."
        confirmLabel="Clear all"
        cancelLabel="Keep it"
        onConfirm={() => {
          setClearing(false)
          onClear()
        }}
        onCancel={() => setClearing(false)}
      />
    </>
  )
}

interface RowProps {
  entry: HistoryEntry
  onRunAgain: (entry: HistoryEntry) => void
  onDelete: (id: string) => void
}

function Row({ entry, onRunAgain, onDelete }: RowProps) {
  const title = entryTitle(entry)
  const when = formatWhen(entry.startedAt)
  return (
    <li className="flex items-center gap-1 border-b border-line py-3">
      <div className="min-w-0 flex-1">
        <h3 className="truncate text-lg leading-tight font-semibold">{title}</h3>
        <p className="mt-1 text-sm text-muted">{when}</p>
        <p className="mt-0.5 text-sm font-medium">
          {entry.presetName && `${MODE_LABEL[entry.config.mode]}, `}
          {entryResult(entry)}
        </p>
        {entry.endedEarly && (
          <p className="mt-1.5 w-fit rounded-md border border-ink/40 px-1.5 py-0.5 text-xs font-semibold">Ended early</p>
        )}
      </div>
      <button
        type="button"
        aria-label={`Run again: ${title}, ${when}`}
        onClick={() => onRunAgain(entry)}
        className={`${SECONDARY} h-12 shrink-0 px-3.5 text-base`}
      >
        Run again
      </button>
      <button
        type="button"
        aria-label={`Delete ${title}, ${when}`}
        onClick={() => onDelete(entry.id)}
        className="-mr-3 grid size-12 shrink-0 place-items-center text-muted"
      >
        <TrashIcon />
      </button>
    </li>
  )
}
