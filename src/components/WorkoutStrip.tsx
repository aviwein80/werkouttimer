import type { Phase } from '../engine/timer.ts'

/** The shape of the whole workout: one block per phase, sized by how long it lasts. */
export function WorkoutStrip({ phases }: { phases: Phase[] }) {
  const blocks = (className: string) => (
    <div className={`flex h-3 overflow-hidden rounded-full ${phases.length <= 40 ? 'gap-0.5' : ''} ${className}`}>
      {phases.map((phase, i) => (
        <div
          key={i}
          className={`min-w-0 bg-linear-to-b from-white/35 to-transparent to-60% ${phase.kind === 'work' ? 'bg-work' : 'bg-rest'}`}
          style={{ flex: `${phase.durationMs} 0 0` }}
        />
      ))}
    </div>
  )
  return (
    <div className="relative" aria-hidden="true">
      {/* A blurred copy underneath, so every block glows in its own colour. */}
      {blocks('absolute inset-x-0 top-0.5 opacity-55 blur-[6px]')}
      {blocks('relative')}
    </div>
  )
}
