import type { Phase } from '../engine/timer.ts'

/** The shape of the whole workout: one block per phase, sized by how long it lasts. */
export function WorkoutStrip({ phases }: { phases: Phase[] }) {
  return (
    <div className={`flex h-3 overflow-hidden rounded-sm ${phases.length <= 40 ? 'gap-0.5' : ''}`} aria-hidden="true">
      {phases.map((phase, i) => (
        <div
          key={i}
          className={`min-w-0 ${phase.kind === 'work' ? 'bg-work' : 'bg-rest'}`}
          style={{ flex: `${phase.durationMs} 0 0` }}
        />
      ))}
    </div>
  )
}
