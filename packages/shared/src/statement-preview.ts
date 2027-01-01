/**
 * The page of a statement to confirm (#1649, « Carte bleue et piles »), for
 * the web and the phone: its name, its blue card (the balances and the
 * columns), the questions of its pile and what its main key says. What
 * « Ajouter » sends stays `buildCommitPayload` of `./import-preview`.
 */

import { amountText } from './amount-text'
import { monthOf, monthWord, ofMonth } from './calendar'
import { effectiveCategoryId, willImport } from './import-preview'
import type {
  ConflictAction,
  DeclinedDecision,
  ExpectedDecision,
  PreviewChoices,
  PreviewRow,
} from './import-preview'
import { formatWholeEuros } from './money'
import { guessedEdit } from './statement-line'
import type { LineGuess } from './statement-line'
import { formatShortDay } from './statements'

/**
 * « Relevé d’octobre », with its year when it is not `thisYear`; several months
 * leave no room for one, their card says it: « Relevé d’octobre et novembre »,
 * « Relevé d’août à octobre ».
 */
export function statementTitle(
  period: { periodStart: string | null; periodEnd: string | null } | undefined,
  thisYear: string,
): string {
  if (!period?.periodStart || !period.periodEnd) return 'Relevé'
  const first = monthOf(period.periodStart)
  const last = monthOf(period.periodEnd)
  const year = last.slice(0, 4)
  if (first === last)
    return `Relevé ${ofMonth(first)}${year === thisYear ? '' : ` ${year}`}`
  const next = monthsBetween(first, last) === 1
  return `Relevé ${ofMonth(first)} ${next ? 'et' : 'à'} ${monthWord(last)}`
}

function monthsBetween(first: string, last: string): number {
  const at = (month: string) =>
    Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7))
  return at(last) - at(first)
}

/** What the rules read of a line of the file. */
interface StatementRow extends PreviewRow {
  bookingDate: string
  balanceAfterCents: number | null
}

/**
 * The account's balance once the statement is in (the file's last one), and
 * without what it adds, so both always follow the figure over them. Null
 * without a balance on the file's last operation, or when the file's own
 * balances do not follow: the page then says the gap instead.
 */
export function statementBalances(
  preview: {
    rows: readonly StatementRow[]
    continuity: { order: string; gaps: readonly unknown[] }
  },
  netCents: number,
): { beforeCents: number; afterCents: number } | null {
  if (preview.rows.length === 0 || preview.continuity.gaps.length > 0)
    return null
  const inFile = [...preview.rows].sort((a, b) => a.index - b.index)
  const latest =
    preview.continuity.order === 'descending' ? inFile[0] : inFile.at(-1)!
  const afterCents = latest.balanceAfterCents
  if (afterCents === null) return null
  return { beforeCents: afterCents - netCents, afterCents }
}

/** « 520 € → 700 € », one balance alone when the statement moves nothing. */
export function balancesLine({
  beforeCents,
  afterCents,
}: {
  beforeCents: number
  afterCents: number
}): string {
  const [before, after] = [beforeCents, afterCents].map(formatWholeEuros)
  return beforeCents === afterCents ? after : `${before} → ${after}`
}

/** How much of Capi's blue is in a column, from the emptiest to the fullest. */
export const STATEMENT_COLUMN_TINTS = { least: 22, grows: 32 } as const

/**
 * The same columns on the full blue card of a done import (the owner,
 * 2027-01-01): how much of the blue's type colour is in them, in percent.
 */
export const DONE_COLUMN_TINT = 14

/** Days 1-7, 8-14, 15-21, 22-28, then the last ones. */
const WEEKS = 5
/** More months than this no longer fit beside the figure. */
const MOST_MONTHS = 6

/**
 * How full each week of the file's month is, 0 to 1, by its operations; each
 * month's when it covers several, the last ones.
 */
export function statementColumns(
  rows: readonly { bookingDate: string }[],
): number[] {
  if (rows.length === 0) return []
  const months = [...new Set(rows.map((row) => monthOf(row.bookingDate)))]
    .sort()
    .slice(-MOST_MONTHS)
  const counts =
    months.length === 1
      ? Array.from(
          { length: WEEKS },
          (_, week) =>
            rows.filter(
              ({ bookingDate }) =>
                Math.floor((Number(bookingDate.slice(8)) - 1) / 7) === week,
            ).length,
        )
      : months.map(
          (month) =>
            rows.filter((row) => monthOf(row.bookingDate) === month).length,
        )
  const most = Math.max(...counts)
  return counts.map((count) => count / most)
}

/**
 * The categories of the new operations, the most frequent first: the discs of
 * « Nouvelles ». Null stands for those without one.
 */
export function mainCategories(
  rows: readonly PreviewRow[],
  choices: PreviewChoices,
  most = 4,
): (string | null)[] {
  const counts = new Map<string | null, number>()
  for (const row of rows) {
    const id = effectiveCategoryId(row, choices)
    counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, most)
    .map(([id]) => id)
}

/** A line Capi has a guess for (#1833). */
interface GuessedRow extends PreviewRow {
  guess?: LineGuess | null
}

/**
 * A question of « À décider »: a charge the file lacks, a captured payment
 * it lacks, maybe declined (#1865), a maybe-same operation, or what Capi thinks a new one is.
 */
export type Decision<TRow, TCharge> =
  | { kind: 'charge'; key: string; charge: TCharge }
  | { kind: 'declined'; key: string; payment: TCharge }
  | { kind: 'duplicate'; key: string; row: TRow }
  | { kind: 'guess'; key: string; row: TRow; guess: LineGuess }

/** The parts of Capi the questions need, as the owner has them on. */
export interface GuessModules {
  /** « Remboursements ». */
  repayments: boolean
  /** « Abonnements ». */
  subscriptions: boolean
}

const asked = (guess: LineGuess, on: GuessModules): boolean =>
  guess.repayment ? on.repayments : on.subscriptions

/** The captured payments the file lacks, maybe declined (#1865). */
export const maybeDeclined = <T extends { maybeDeclined?: boolean }>(preview: {
  unmatchedManual?: readonly T[] | null
}): T[] => (preview.unmatchedManual ?? []).filter((one) => one.maybeDeclined)

/** What « Pas dans le relevé » lists: the rest, nothing to answer. */
export const notInStatement = <T extends { maybeDeclined?: boolean }>(preview: {
  unmatchedManual?: readonly T[] | null
}): T[] => (preview.unmatchedManual ?? []).filter((one) => !one.maybeDeclined)

/**
 * The questions of a statement: the charges it lacks first, then the
 * payments maybe declined, the maybe-same operations, and what Capi thinks the new ones are.
 */
export function statementDecisions<
  TRow extends GuessedRow,
  TCharge extends { id: string; maybeDeclined?: boolean },
>(
  preview: {
    rows: readonly TRow[]
    missingExpected: readonly TCharge[]
    unmatchedManual?: readonly TCharge[]
  } | null,
  on: GuessModules = { repayments: true, subscriptions: true },
): Decision<TRow, TCharge>[] {
  if (!preview) return []
  return [
    ...preview.missingExpected.map((charge) => ({
      kind: 'charge' as const,
      key: charge.id,
      charge,
    })),
    ...maybeDeclined(preview).map((payment) => ({
      kind: 'declined' as const,
      key: payment.id,
      payment,
    })),
    ...preview.rows
      .filter((row) => row.status === 'conflict')
      .sort((a, b) => a.lineNumber - b.lineNumber)
      .map((row) => ({
        kind: 'duplicate' as const,
        key: `line-${row.lineNumber}`,
        row,
      })),
    ...[...preview.rows]
      .sort((a, b) => a.lineNumber - b.lineNumber)
      .flatMap((row) =>
        row.guess && asked(row.guess, on)
          ? [
              {
                kind: 'guess' as const,
                key: `guess-${row.lineNumber}`,
                row,
                guess: row.guess,
              },
            ]
          : [],
      ),
  ]
}

/** « Oui », « Non », or « Autre »: said in the line's own panel. */
export type GuessAnswer = 'yes' | 'no' | 'other'

export type Answer =
  | ConflictAction
  | ExpectedDecision
  | DeclinedDecision
  | GuessAnswer

/** The choices once a question is answered; without an answer, taken back. */
export function answerDecision(
  choices: PreviewChoices,
  decision: Decision<PreviewRow, { id: string }>,
  answer?: Answer,
): PreviewChoices {
  if (decision.kind === 'charge')
    return {
      ...choices,
      expected: {
        ...choices.expected,
        [decision.charge.id]: answer as ExpectedDecision | undefined,
      },
    }
  if (decision.kind === 'declined')
    return {
      ...choices,
      declined: {
        ...choices.declined,
        [decision.payment.id]: answer as DeclinedDecision | undefined,
      },
    }
  if (decision.kind === 'guess') {
    // Its panel already said it.
    if (answer === 'other') return choices
    return {
      ...choices,
      edits: {
        ...choices.edits,
        [decision.row.lineNumber]:
          answer === 'yes' ? guessedEdit(decision.guess) : undefined,
      },
    }
  }
  return {
    ...choices,
    conflicts: {
      ...choices.conflicts,
      [decision.row.lineNumber]: answer as ConflictAction | undefined,
    },
  }
}

/** The answers to a maybe-same operation, the one kept without any first. */
export const DUPLICATE_ANSWERS = [
  { value: 'skip', label: 'La même' },
  { value: 'import', label: 'Une autre' },
] as const satisfies readonly { value: ConflictAction; label: string }[]

/** The answers to a charge the file lacks, the one kept without any first. */
export const CHARGE_ANSWERS = [
  { value: 'keep', label: 'Plus tard' },
  { value: 'end', label: 'Résilier' },
  { value: 'delete', label: 'Supprimer' },
] as const satisfies readonly { value: ExpectedDecision; label: string }[]

/** The answers to a payment maybe declined (#1865), the safe one first. */
export const DECLINED_ANSWERS = [
  { value: 'keep', label: 'Garder' },
  { value: 'delete', label: 'Supprimer' },
] as const satisfies readonly { value: DeclinedDecision; label: string }[]

/** The answers to what Capi thinks a line is. */
export const GUESS_ANSWERS = [
  { value: 'yes', label: 'Oui' },
  { value: 'no', label: 'Non' },
  { value: 'other', label: 'Autre' },
] as const satisfies readonly { value: GuessAnswer; label: string }[]

/** « 12 », « 1er », « 30 sept. » outside `month`: a day said on a card. */
function dayWords(date: string, month: string): string {
  if (monthOf(date) !== month) return formatShortDay(date, month.slice(0, 4))
  const day = Number(date.slice(8))
  return day === 1 ? '1er' : String(day)
}

/** « Déjà notée le 12 ? », with the month when it is not the operation's. */
export function duplicateWords(row: {
  bookingDate: string
  existing: { bookingDate: string } | null
}): string {
  if (!row.existing) return 'Déjà notée\u00A0?'
  const day = dayWords(row.existing.bookingDate, monthOf(row.bookingDate))
  return `Déjà notée le ${day}\u00A0?`
}

/** « Pas prélevé le 5 », with the month when it is not the file's last. */
export const missingChargeWords = (
  on: string,
  periodEnd: string | null,
): string => `Pas prélevé le ${dayWords(on, monthOf(periodEnd ?? ''))}`

/** « Peut-être refusé le 5 », with the month when it is not the file's last. */
export const maybeDeclinedWords = (
  day: string,
  periodEnd: string | null,
): string => `Peut-être refusé le ${dayWords(day, monthOf(periodEnd ?? ''))}`

/** A charge without its minus, an income with its plus: its side is known. */
export const chargeAmount = (cents: number): string =>
  amountText(cents, { sign: cents > 0 ? 'always' : 'none' })

/** How many operations the main key adds. */
export const addedCount = (
  rows: readonly PreviewRow[],
  choices: PreviewChoices,
): number => rows.filter((row) => willImport(row, choices)).length

/** « Ajouter les 21 opérations »; with nothing to add it only confirms. */
export function addWords(count: number): string {
  if (count === 0) return 'Valider le relevé'
  return count === 1 ? 'Ajouter l’opération' : `Ajouter les ${count} opérations`
}
