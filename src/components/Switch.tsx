interface Props {
  label: string
  /** One line on what it does, when the label is not enough. */
  note?: string
  checked: boolean
  onChange: (checked: boolean) => void
}

export function Switch({ label, note, checked, onChange }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="group flex min-h-12 w-full items-center justify-between gap-4 text-left text-base font-medium"
    >
      <span className={note && 'py-2'}>
        {label}
        {note && <span className="mt-0.5 block text-sm leading-snug font-normal text-muted">{note}</span>}
      </span>
      <span className="flex h-7 w-12 shrink-0 items-center rounded-full bg-line p-0.75 shadow-[inset_0_1px_3px_rgb(0_0_0/0.3)] transition-colors group-aria-checked:bg-accent">
        <span className="size-5.5 rounded-full bg-white shadow-[0_1px_3px_rgb(0_0_0/0.45)] transition-transform duration-300 ease-(--spring) group-aria-checked:translate-x-5 motion-reduce:transition-none" />
      </span>
    </button>
  )
}
