interface Props {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}

export function Switch({ label, checked, onChange }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="group flex h-12 w-full items-center justify-between gap-4 text-left text-base font-medium"
    >
      {label}
      <span className="flex h-7 w-12 shrink-0 items-center rounded-full bg-line p-0.75 transition-colors group-aria-checked:bg-ink">
        <span className="size-5.5 rounded-full bg-ground transition-transform group-aria-checked:translate-x-5" />
      </span>
    </button>
  )
}
