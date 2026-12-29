/**
 * What the card of a money panel says under its figure (#1631), a line each:
 * a few everyday words, then a value already written. The same on the web and
 * the phone. Amounts are integer cents, days `YYYY-MM-DD` strings.
 */

import { formatPrice } from './crypto-format'
import type { AccountKind } from './dashboard'
import { formatBudgetAmount, formatCents, formatWholeEuros } from './money'
import { formatShortDay } from './period'
import type { SetAsidePlan } from './set-aside'

export interface PanelFact {
  label: string
  value: string
  /** Gained or lost: the value in a small pill. */
  tone?: 'good' | 'bad'
  /** What the panel changes: read first, bigger than what was. */
  strong?: boolean
  /** Why the amount can't be saved, in red (`factsWithin`). */
  wrong?: boolean
}

const WEEKDAY = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  timeZone: 'UTC',
})

const dayAndMonth = (day: string, today: string) =>
  formatShortDay(day, today.slice(0, 4))

/** « Aujourd’hui », « Lundi 30 nov. »: the day chosen, in its field. */
export function chosenDay(day: string, today: string): string {
  if (day === '') return 'Choisir un jour'
  if (day === today) return 'Aujourd’hui'
  const [year, month, date] = day.split('-').map(Number)
  const weekday = WEEKDAY.format(new Date(Date.UTC(year, month - 1, date)))
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)} ${dayAndMonth(day, today)}`
}

/** « Le 30 nov. », « Aujourd’hui » in front of what was known that day. */
const knownOn = (day: string, today: string) =>
  day === today ? 'Aujourd’hui' : `Le ${dayAndMonth(day, today)}`

/** The latest value or balance before the one typed. */
export function lastValueFacts(
  last: { valueCents: number | null; valueDate: string | null },
  today: string,
): PanelFact[] {
  if (last.valueCents === null || last.valueDate === null) return []
  return [
    {
      label: knownOn(last.valueDate, today),
      value: formatWholeEuros(last.valueCents),
    },
  ]
}

/**
 * « Mes soldes »: an account's last balance, named beside the one asked for:
 * « Solde du 28 nov. ». Always a line, so the card keeps its height from one
 * account to the next.
 */
export function lastBalanceFacts(
  account: { balanceCents: number | null; balanceDate: string | null },
  today: string,
): PanelFact[] {
  const { balanceCents: cents, balanceDate: day } = account
  if (cents === null || day === null) {
    return [{ label: 'Dernier solde', value: 'Aucun' }]
  }
  const label =
    day === today
      ? 'Déjà saisi aujourd’hui'
      : `Solde du ${dayAndMonth(day, today)}`
  return [{ label, value: formatWholeEuros(cents) }]
}

/** The latest price of one part. */
export function lastPriceFacts(
  line: { priceEur: string | null; priceDay: string | null },
  today: string,
): PanelFact[] {
  if (line.priceEur === null || line.priceDay === null) return []
  return [
    { label: knownOn(line.priceDay, today), value: formatPrice(line.priceEur) },
  ]
}

/** « Liquidités »: what the lines are worth beside the cash. */
export function placedFacts(
  lines: readonly { valueCents: number | null }[],
): PanelFact[] {
  if (lines.length === 0) return []
  const cents = lines.reduce((sum, line) => sum + (line.valueCents ?? 0), 0)
  return [{ label: 'Déjà placé', value: formatWholeEuros(cents) }]
}

/** The dividends of the year of the one typed, it included. */
export function dividendFacts(
  dividends: readonly { id: string; paidOn: string; amountCents: number }[],
  typed: { id?: string; paidOn: string; cents: number | null },
  today: string,
): PanelFact[] {
  const year = (typed.paidOn || today).slice(0, 4)
  const others = dividends.filter(
    ({ id, paidOn }) => id !== typed.id && paidOn.startsWith(year),
  )
  const cents = others.reduce(
    (sum, { amountCents }) => sum + amountCents,
    typed.cents ?? 0,
  )
  return [
    {
      label: year === today.slice(0, 4) ? 'Cette année' : `En ${year}`,
      value: formatCents(cents),
    },
  ]
}

/** What a panel does with an envelope's money. */
export type EnvelopeMove = 'add' | 'withdraw' | 'move'

const AFTER: Record<EnvelopeMove, string> = {
  add: 'Après l’ajout',
  withdraw: 'Après le retrait',
  move: 'Après le déplacement',
}

/**
 * « Ajouter », « Retirer », « Déplacer »: what the envelope on the card holds
 * now, then with the amount typed. `free`: the account's money outside every
 * envelope, in its place.
 */
export function envelopeMoveFacts(
  move: EnvelopeMove,
  held: { cents: number; free?: boolean },
  typed: number | null,
): PanelFact[] {
  const after =
    move === 'add' ? held.cents + (typed ?? 0) : held.cents - (typed ?? 0)
  const before = move === 'add' ? 'Déjà de côté' : 'De côté'
  return [
    {
      label: held.free ? 'Disponibles' : before,
      value: formatBudgetAmount(held.cents),
    },
    {
      label: AFTER[move],
      value: typed === null ? '—' : formatBudgetAmount(Math.max(0, after)),
      strong: true,
    },
  ]
}

/**
 * « Mettre de côté »: the year's charges, then each month's share when today's
 * amount is more, to catch up.
 */
export function yearFacts(
  year: { totalCents: number },
  plan: SetAsidePlan,
): PanelFact[] {
  const facts = [
    {
      label: 'À payer dans l’année',
      value: formatWholeEuros(year.totalCents),
    },
  ]
  if (plan.nowCents > plan.monthlyCents)
    facts.push({
      label: 'Les mois suivants',
      value: formatWholeEuros(plan.monthlyCents),
    })
  return facts
}

/** A reserve's part of each month: how far it is from its target. */
export function reserveFacts(reserve: {
  totalCents: number
  targetCents: number | null
}): PanelFact[] {
  const facts = [
    { label: 'De côté', value: formatWholeEuros(reserve.totalCents) },
  ]
  if (reserve.targetCents !== null)
    facts.push({
      label: 'Objectif',
      value: formatWholeEuros(reserve.targetCents),
    })
  return facts
}

/** What « Montant investi » reads of an account's performance. */
export interface InvestedPerformance {
  valueCents: number | null
  valueDate: string | null
  /** What counts as invested at the latest value. */
  contributionsCents: number | null
  linkedTransfersCount: number
}

/**
 * What the account gained with the amount typed, null when it can't be told
 * before saving. The amount counts from its day: the transfers made between
 * that day and the latest value add to it, known from the day the panel opened
 * on, or later when there is none.
 */
function gainWith(
  performance: InvestedPerformance,
  start: { amountCents: number | null; on: string },
  typed: { cents: number | null; on: string },
): number | null {
  const { valueCents, valueDate, contributionsCents } = performance
  if (valueCents === null || valueDate === null || typed.cents === null)
    return null
  // After the latest value, the amount waits for the next one.
  if (typed.on > valueDate) return null
  const none = performance.linkedTransfersCount === 0 && typed.on >= start.on
  if (typed.on === valueDate || none) return valueCents - typed.cents
  if (typed.on !== start.on || start.amountCents === null) return null
  const added = (contributionsCents ?? start.amountCents) - start.amountCents
  return valueCents - typed.cents - added
}

/**
 * « Montant investi »: the latest value, then what the typed amount leaves
 * gained or lost.
 */
export function investedFacts(
  type: AccountKind,
  performance: InvestedPerformance,
  {
    start,
    typed,
  }: {
    /** What the panel opened on (`investedStart`). */
    start: { amountCents: number | null; on: string }
    typed: { cents: number | null; on: string }
  },
): PanelFact[] {
  if (performance.valueCents === null) return []
  const gain = gainWith(performance, start, typed)
  return [
    {
      label: type === 'brokerage' ? 'Valeur du PEA' : 'Valeur du compte',
      value: formatWholeEuros(performance.valueCents),
    },
    gain === null
      ? { label: 'Gagné', value: '—' }
      : {
          label: gain < 0 ? 'Perdu' : 'Gagné',
          value: formatWholeEuros(Math.abs(gain)),
          tone: gain < 0 ? 'bad' : 'good',
        },
  ]
}
