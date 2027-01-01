import { describe, expect, it } from 'vitest'
import { buildCommitPayload, EMPTY_CHOICES } from './import-preview'
import type { PreviewRow } from './import-preview'
import {
  addWords,
  addedCount,
  answerDecision,
  balancesLine,
  chargeAmount,
  duplicateWords,
  mainCategories,
  maybeDeclinedWords,
  missingChargeWords,
  notInStatement,
  statementBalances,
  statementColumns,
  statementDecisions,
  statementTitle,
} from './statement-preview'

/** Synthetic rows only. */
const row = (
  index: number,
  change: Partial<PreviewRow> & {
    bookingDate?: string
    balanceAfterCents?: number | null
  } = {},
) => ({
  index,
  lineNumber: index + 2,
  amountCents: -1000,
  status: 'new' as const,
  categoryId: null,
  needsReview: false,
  manualMatch: null,
  bookingDate: '2026-10-12',
  balanceAfterCents: null,
  ...change,
})
const plain = (text: string) => text.replace(/\s/g, ' ')

describe('a statement’s name', () => {
  const title = (periodStart: string | null, periodEnd: string | null) =>
    statementTitle({ periodStart, periodEnd }, '2026')

  it('is its month’s, its months’ when it covers several', () => {
    expect(title('2026-10-02', '2026-10-30')).toBe('Relevé d’octobre')
    expect(title('2026-10-02', '2026-11-03')).toBe(
      'Relevé d’octobre et novembre',
    )
    expect(title('2026-08-02', '2026-10-30')).toBe('Relevé d’août à octobre')
  })

  it('says another year of one month, and nothing of an unknown period', () => {
    expect(title('2025-12-01', '2025-12-31')).toBe('Relevé de décembre 2025')
    expect(title('2025-07-01', '2025-10-28')).toBe(
      'Relevé de juillet à octobre',
    )
    expect(title('2025-12-20', '2026-01-10')).toBe(
      'Relevé de décembre et janvier',
    )
    expect(title(null, null)).toBe('Relevé')
    expect(statementTitle(undefined, '2026')).toBe('Relevé')
  })
})

describe('the blue card', () => {
  const rows = [
    row(0, { balanceAfterCents: 51_000 }),
    row(1, { balanceAfterCents: 70_000, amountCents: 19_000 }),
  ]
  const continuity = { order: 'ascending', gaps: [] }

  it('ends on the file’s last balance, before what it adds', () => {
    const balances = statementBalances({ rows, continuity }, 18_000)
    expect(balances).toEqual({ beforeCents: 52_000, afterCents: 70_000 })
    expect(plain(balancesLine(balances!))).toBe('520 € → 700 €')
  })

  it('reads a file sorted newest first from its first line', () => {
    const newestFirst = { order: 'descending', gaps: [] }
    expect(
      statementBalances({ rows, continuity: newestFirst }, 0)?.afterCents,
    ).toBe(51_000)
  })

  it('says one balance when nothing moves, none when it is not known', () => {
    const same = statementBalances({ rows, continuity }, 0)!
    expect(plain(balancesLine(same))).toBe('700 €')
    expect(statementBalances({ rows: [], continuity }, 0)).toBeNull()
    expect(statementBalances({ rows: [row(0)], continuity }, 0)).toBeNull()
    expect(
      statementBalances({ rows, continuity: { ...continuity, gaps: [{}] } }, 0),
    ).toBeNull()
  })

  it('has a column a week, or a month when there are several', () => {
    const on = (...days: string[]) =>
      statementColumns(days.map((bookingDate) => ({ bookingDate })))
    expect(on('2026-10-01', '2026-10-07', '2026-10-08', '2026-10-31')).toEqual([
      1, 0.5, 0, 0, 0.5,
    ])
    expect(on('2026-11-02', '2026-10-01', '2026-10-31')).toEqual([1, 0.5])
    expect(on('2026-10-29')).toEqual([0, 0, 0, 0, 1])
    expect(on()).toEqual([])
  })

  it('shows the main categories, as picked', () => {
    const news = [
      row(0, { categoryId: 'fun' }),
      row(1, { categoryId: 'food' }),
      row(2),
      row(3, { categoryId: 'food' }),
    ]
    expect(mainCategories(news, EMPTY_CHOICES)).toEqual(['food', 'fun', null])
    expect(
      mainCategories(news, { ...EMPTY_CHOICES, categories: { 4: 'food' } }, 1),
    ).toEqual(['food'])
  })
})

describe('the pile of questions', () => {
  const same = row(0, { status: 'conflict' })
  const [charge, duplicate] = statementDecisions({
    rows: [row(1), same],
    missingExpected: [{ id: 'charge-1' }],
  })

  it('asks the missing charges first, then the maybe-same operations', () => {
    expect([charge.key, duplicate.key]).toEqual(['charge-1', 'line-2'])
    expect(statementDecisions(null)).toEqual([])
  })

  it('sends what was answered, and nothing once taken back', () => {
    const answered = answerDecision(
      answerDecision(EMPTY_CHOICES, charge, 'end'),
      duplicate,
      'import',
    )
    expect(buildCommitPayload([same], answered)).toEqual({
      conflictResolutions: [{ rowIndex: 0, action: 'import' }],
      categoryOverrides: [],
      expectedDecisions: [{ transactionId: 'charge-1', action: 'end' }],
    })
    const back = answerDecision(answerDecision(answered, duplicate), charge)
    expect(buildCommitPayload([same], back)).toEqual(
      buildCommitPayload([same], EMPTY_CHOICES),
    )
  })

  it('asks about the payments maybe declined, and sends the answer (#1865)', () => {
    const preview = {
      rows: [same],
      missingExpected: [],
      unmatchedManual: [
        { id: 'typed' },
        { id: 'refused', maybeDeclined: true },
        { id: 'kept', maybeDeclined: false },
      ],
    }
    const [declined, other] = statementDecisions(preview)
    expect([declined.key, other.key]).toEqual(['refused', 'line-2'])
    expect(notInStatement(preview).map(({ id }) => id)).toEqual([
      'typed',
      'kept',
    ])
    const answered = answerDecision(EMPTY_CHOICES, declined, 'delete')
    expect(buildCommitPayload([], answered).declinedDecisions).toEqual([
      { transactionId: 'refused', action: 'delete' },
    ])
    expect(
      buildCommitPayload([], answerDecision(answered, declined)),
    ).not.toHaveProperty('declinedDecisions')
    expect(maybeDeclinedWords('2026-10-04', '2026-10-31')).toBe(
      'Peut-être refusé le 4',
    )
  })

  it('says the day, with its month when it is another', () => {
    const words = (bookingDate: string) =>
      plain(
        duplicateWords({
          bookingDate: '2026-10-12',
          existing: { bookingDate },
        }),
      )
    expect(words('2026-10-01')).toBe('Déjà notée le 1er ?')
    expect(words('2026-09-30')).toBe('Déjà notée le 30 sept. ?')
    expect(plain(duplicateWords({ ...same, existing: null }))).toBe(
      'Déjà notée ?',
    )
    expect(missingChargeWords('2026-12-05', '2026-12-31')).toBe(
      'Pas prélevé le 5',
    )
    expect(missingChargeWords('2026-11-28', '2026-12-31')).toBe(
      'Pas prélevé le 28 nov.',
    )
  })

  it('says a charge without its minus, an income with its plus', () => {
    expect(plain(chargeAmount(-1190))).toBe('11,90 €')
    expect(plain(chargeAmount(210_000))).toBe('+2 100,00 €')
  })

  it('counts on the main key what it adds', () => {
    expect(addedCount([row(1), same], EMPTY_CHOICES)).toBe(1)
    expect(addWords(21)).toBe('Ajouter les 21 opérations')
    expect(addWords(1)).toBe('Ajouter l’opération')
    expect(addWords(0)).toBe('Valider le relevé')
  })
})
