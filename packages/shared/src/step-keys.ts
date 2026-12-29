import { formatBudgetAmount } from './money'

/**
 * The two keys on each side of a big figure (#1691, the owner's « De chaque
 * côté »): each says what a tap does. The web and the phone say the same.
 */

/** One key; `off` greys it. */
export interface StepKey {
  /** « −10 € ». */
  text: string
  /** « Moins 10 € », for readers. */
  label: string
  off: boolean
}

/** Of the budgets, the incomes, the margin: never a private amount. */
export const stepEuros = (cents: number) => `${cents / 100}\u00a0€`

/** « −10 € » on the key, « Moins 10 € » for readers, then what it is for. */
export function stepWords(size: string, what = '') {
  const of = what && ` ${what}`
  return {
    less: { text: `−${size}`, label: `Moins ${size}${of}` },
    more: { text: `+${size}`, label: `Plus ${size}${of}` },
  }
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
    less: { ...words(steps.less).less, off: steps.less === 0 },
    more: { ...words(steps.more).more, off: steps.more === 0 },
  }
}
