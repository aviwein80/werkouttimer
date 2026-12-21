import { useState, type FormEvent } from 'react'
import { describeConfig, MAX_NAME_LENGTH, suggestName, type Preset } from '../engine/presets.ts'
import { currentConfig, type WorkoutSettings } from '../engine/workout.ts'
import { Sheet } from './Sheet.tsx'
import { PRIMARY, SECONDARY, TEXT_FIELD } from './styles.ts'

interface Props {
  open: boolean
  onClose: () => void
  presets: Preset[]
  /** The setup that Save would store. */
  settings: WorkoutSettings
  onSave: (name: string) => void
  onLoad: (preset: Preset) => void
  onRename: (id: string, name: string) => void
  onDelete: (id: string) => void
}

export function PresetsSheet({ open, onClose, presets, settings, onSave, onLoad, onRename, onDelete }: Props) {
  const [name, setName] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const config = currentConfig(settings)

  const save = (e: FormEvent) => {
    e.preventDefault()
    onSave(name)
    setName('')
  }
  const close = () => {
    setEditing(null)
    onClose()
  }

  return (
    <Sheet title="Presets" open={open} onClose={close}>
      <form onSubmit={save}>
        <label htmlFor="preset-name" className="text-base font-semibold">
          Save this setup
        </label>
        <p className="mt-0.5 text-sm text-muted">{describeConfig(config)}</p>
        <div className="mt-3 flex gap-2">
          <input
            id="preset-name"
            type="text"
            value={name}
            maxLength={MAX_NAME_LENGTH}
            placeholder={suggestName(config)}
            enterKeyHint="done"
            autoComplete="off"
            onChange={(e) => setName(e.currentTarget.value)}
            className={TEXT_FIELD}
          />
          <button type="submit" className={`${PRIMARY} h-12 shrink-0 px-5 text-base`}>
            Save
          </button>
        </div>
      </form>

      <ul className="mt-6 border-t border-line">
        {presets.map((preset) => (
          <li key={preset.id} className="border-b border-line">
            {editing === preset.id ? (
              <EditRow
                preset={preset}
                onRename={(next) => {
                  onRename(preset.id, next)
                  setEditing(null)
                }}
                onDelete={() => {
                  onDelete(preset.id)
                  setEditing(null)
                }}
              />
            ) : (
              <div className="flex items-stretch">
                <button type="button" onClick={() => onLoad(preset)} className="min-h-16 min-w-0 flex-1 py-3 text-left">
                  <span className="block truncate text-lg leading-tight font-semibold">{preset.name}</span>
                  <span className="mt-0.5 block truncate text-sm text-muted">{describeConfig(preset.config)}</span>
                </button>
                <button
                  type="button"
                  aria-label={`Edit ${preset.name}`}
                  onClick={() => setEditing(preset.id)}
                  className="-mr-3 min-w-12 px-3 text-base font-medium text-muted"
                >
                  Edit
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {presets.length === 0 && (
        <p className="mt-6 text-base text-muted">No presets yet. Set up a workout, then save it above.</p>
      )}
    </Sheet>
  )
}

function EditRow({ preset, onRename, onDelete }: { preset: Preset; onRename: (name: string) => void; onDelete: () => void }) {
  const [name, setName] = useState(preset.name)
  return (
    <form
      className="grid grid-cols-2 gap-2 py-3"
      onSubmit={(e) => {
        e.preventDefault()
        onRename(name)
      }}
    >
      <input
        type="text"
        aria-label="Preset name"
        autoFocus
        value={name}
        maxLength={MAX_NAME_LENGTH}
        enterKeyHint="done"
        autoComplete="off"
        onChange={(e) => setName(e.currentTarget.value)}
        className={`${TEXT_FIELD} col-span-2`}
      />
      <button type="button" onClick={onDelete} className={`${SECONDARY} h-12 text-base`}>
        Delete
      </button>
      <button type="submit" className={`${PRIMARY} h-12 text-base`}>
        Save name
      </button>
    </form>
  )
}
