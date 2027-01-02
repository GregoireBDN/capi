import { centsToInput, parseEurosToCents } from './amounts'
import type { FigureBar } from './figure-bar'
import { formatSignedWholeEuros, formatWholeEuros } from './money'
import type { PanelFact } from './panel-facts'
import { formatShortDay } from './period'
import { stepWords } from './step-keys'
import type { StepKeys } from './step-keys'

/**
 * The rate of a savings account and the interest it brings (#2001), the same
 * words on the web and the phone. A rate is in basis points (170 = 1,7 %),
 * typed like an amount: two decimals at most, never a float.
 */

/** The highest rate the API takes, 20 %. */
export const RATE_MAX_BPS = 2_000
/** What − and + move it by, 0,1 %. */
const RATE_STEP_BPS = 10

export interface RateFrom {
  /** `YYYY-MM-DD`. */
  effectiveFrom: string
  bps: number
}

/** « 1,7 », « 2,45 », « 3 »: a rate as typed. */
export const rateInput = (bps: number) =>
  centsToInput(bps).replace(/(,\d)0$/, '$1')

/** « 1,7 % ». */
export const formatRate = (bps: number) => `${rateInput(bps)}\u00a0%`

/** What is typed, in basis points; null while it is not a rate. */
export function parseRate(text: string): number | null {
  const bps = parseEurosToCents(text)
  return bps === null || bps > RATE_MAX_BPS ? null : bps
}

/** − and + against the rate. */
export function rateStep(
  text: string,
  onChange: (text: string) => void,
): StepKeys {
  const bps = parseRate(text) ?? 0
  const words = stepWords(formatRate(RATE_STEP_BPS))
  return {
    less: { label: words.less, off: bps <= 0 },
    more: { label: words.more, off: bps >= RATE_MAX_BPS },
    onStep: (by) =>
      onChange(
        rateInput(
          Math.min(Math.max(bps + by * RATE_STEP_BPS, 0), RATE_MAX_BPS),
        ),
      ),
  }
}

/** « Par an +143 € »: what the rate brings on today's balance. */
export function rateFacts(
  balanceCents: number | null,
  text: string,
): PanelFact[] {
  const bps = parseRate(text)
  const cents =
    bps === null || balanceCents === null
      ? null
      : Math.round((Math.max(balanceCents, 0) * bps) / 10_000)
  return [
    {
      label: 'Par an',
      value: cents === null ? '—' : formatSignedWholeEuros(cents),
      strong: true,
    },
  ]
}

/**
 * What the panel opens on: the rate that applies today, or the first one to
 * come. Its day is the start of the year for a first rate, else the start of
 * the month, so a new rate never rewrites the months before by itself.
 */
export function rateDraft(
  rates: readonly RateFrom[],
  today: string,
): { rate: string; day: string } {
  if (rates.length === 0) return { rate: '', day: `${today.slice(0, 4)}-01-01` }
  const current = currentRate(rates, today)
  if (current.effectiveFrom > today)
    return { rate: rateInput(current.bps), day: current.effectiveFrom }
  const month = `${today.slice(0, 7)}-01`
  return {
    rate: rateInput(current.bps),
    day: current.effectiveFrom > month ? current.effectiveFrom : month,
  }
}

/** The rate that applies today, or the first one to come. */
export function currentRate(
  rates: readonly RateFrom[],
  today: string,
): RateFrom {
  const sorted = [...rates].sort((a, b) =>
    a.effectiveFrom.localeCompare(b.effectiveFrom),
  )
  return (
    sorted.filter((rate) => rate.effectiveFrom <= today).at(-1) ?? sorted[0]
  )
}

/** The day already has this rate: there is nothing to save. */
export function saysNothingNew(
  rates: readonly RateFrom[],
  day: string,
  bps: number,
): boolean {
  if (rates.length === 0) return false
  const applied = currentRate(rates, day)
  return applied.effectiveFrom <= day && applied.bps === bps
}

/** « Depuis le 1 janv. », « Dès le 1 févr. » for a rate to come. */
export const rateSince = (day: string, today: string) =>
  `${day > today ? 'Dès' : 'Depuis'} le ${formatShortDay(day, today.slice(0, 4))}`

/** The year's interest: what is earned in the fill, the rest to come. */
export function interestBar({
  earnedCents,
  totalCents,
}: {
  earnedCents: number
  totalCents: number
}): FigureBar {
  // Whole euros that always add up to the figure above.
  const earned = Math.round(earnedCents / 100)
  const coming = Math.round(totalCents / 100) - earned
  return {
    share: totalCents > 0 ? Math.min(earnedCents / totalCents, 1) : 0,
    said:
      earned === 0
        ? 'Rien encore'
        : `${formatWholeEuros(earned * 100)} gagné${earned > 1 ? 's' : ''}`,
    rest: coming > 0 ? `${formatWholeEuros(coming * 100)} à venir` : '',
    over: false,
  }
}
