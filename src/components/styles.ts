/** The one solid button on a screen: the thing you most likely came to press. */
export const PRIMARY = 'grid place-items-center rounded-2xl bg-ink font-bold text-ground transition-transform active:scale-98'

export const SECONDARY =
  'grid place-items-center rounded-2xl border border-ink/55 font-semibold transition-colors active:bg-ink/10 aria-disabled:opacity-35'

export const CHIP =
  'h-12 rounded-full border border-line text-base font-medium transition-colors ' +
  'aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-ground'

export const TEXT_FIELD =
  'h-12 w-full min-w-0 rounded-xl border border-line bg-transparent px-4 text-base font-medium placeholder:text-muted focus:border-ink focus:outline-none'
