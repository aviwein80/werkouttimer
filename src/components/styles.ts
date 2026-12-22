/** The one solid button on a screen: the thing you most likely came to press. */
const SOLID = 'press grid place-items-center rounded-2xl font-bold [--press:0.97]'

/** On the running screen, and in questions, where colour is spoken for: ink on ground. */
export const PRIMARY = `${SOLID} solid-ink`

/** On the setup screen and in its sheets: the colour of the chosen mode. */
export const ACCENT = `${SOLID} solid-accent`

export const SECONDARY =
  'press glass grid place-items-center rounded-2xl font-semibold [--press:0.96] aria-disabled:opacity-35'

export const CHIP = 'press chip h-12 rounded-full text-base font-medium'

export const TEXT_FIELD =
  'h-12 w-full min-w-0 rounded-xl border border-line bg-ground/60 px-4 text-base font-medium placeholder:text-muted focus:border-accent focus:outline-none'
