import type { Theme } from '#/lib/theme'

/** The colours of a theme that say which side an amount is on. */
const TELLING = [
  'good',
  'bad',
  'income',
  'expense',
  'over',
  'amber',
  'destructive',
] as const

/**
 * The colour a hidden amount takes when its own would tell something (green
 * for money in, amber or red for money out): the ink. Undefined when it keeps
 * the colour of the text around it, grey, or white on a blue bar.
 */
export function hiddenInk(
  color: unknown,
  theme: Pick<Theme, 'foreground' | (typeof TELLING)[number]>,
): string | undefined {
  return TELLING.some((tone) => theme[tone] === color)
    ? theme.foreground
    : undefined
}
