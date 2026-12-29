import { formatBudgetAmount } from './money'

/**
 * The − and + keys against a big figure (#1691): what a tap does is said to
 * readers, « Moins 10 € ». The web and the phone say the same.
 */

/** One key; `off` greys it. */
export interface StepKey {
  /** « Moins 10 € », for readers. */
  label: string
  off: boolean
}

export interface StepKeys {
  less: StepKey
  more: StepKey
  onStep: (by: 1 | -1) => void
}

/** Of the budgets, the incomes, the margin: never a private amount. */
export const stepEuros = (cents: number) => `${cents / 100}\u00a0€`

/** « Moins 5 % de marge », « Plus 5 % de marge ». */
export function stepWords(size: string, what = '') {
  const of = what && ` ${what}`
  return { less: `Moins ${size}${of}`, more: `Plus ${size}${of}` }
}

/** The keys of an amount taken from an envelope: the last step is what is left. */
export function cutWords(
  steps: { less: number; more: number },
  stepCents: number,
  name: string,
): { less: StepKey; more: StepKey } {
  const words = (cents: number) =>
    stepWords(
      cents === 0 || cents === stepCents
        ? stepEuros(stepCents)
        : formatBudgetAmount(cents),
      `à ${name}`,
    )
  return {
    less: { label: words(steps.less).less, off: steps.less === 0 },
    more: { label: words(steps.more).more, off: steps.more === 0 },
  }
}
