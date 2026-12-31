import { describe, expect, it } from 'vitest'
import {
  buildCommitPayload,
  EMPTY_CHOICES,
  withLineSaid,
} from './import-preview'
import type { PreviewRow } from './import-preview'
import { answerDecision, statementDecisions } from './statement-preview'
import {
  guessedEdit,
  guessWords,
  lineChoices,
  lineRepaymentOptions,
  lineTags,
  NOTHING_SAID,
  transferCategoryId,
  withKind,
  withSaid,
} from './statement-line'
import type { LineEdit, LineGuess } from './statement-line'

const row = (over: Partial<PreviewRow> & { guess?: LineGuess }) => ({
  index: 0,
  lineNumber: 2,
  amountCents: -6_400,
  status: 'new' as const,
  categoryId: 'food',
  needsReview: false,
  manualMatch: null,
  ...over,
})

const half = (contactId: string | null, name: string): LineEdit['share'] => ({
  people: [{ contactId, name }],
  mode: 'half',
  texts: [],
})

const REPAID: LineGuess = {
  repayment: {
    contactId: 'camille',
    contactName: 'Camille',
    links: [{ receivableId: 'r1', amountCents: 3_200, label: 'Zinc Fictif' }],
  },
  subscription: null,
}
const MONTHLY: LineGuess = { repayment: null, subscription: 'monthly' }

describe('the questions about new lines', () => {
  const rows = [
    row({ index: 0, lineNumber: 3, amountCents: 3_200, guess: REPAID }),
    row({ index: 1, lineNumber: 2, guess: MONTHLY }),
  ]
  const preview = { rows, missingExpected: [] }

  it('asks them in the order of the file, without a switched-off module', () => {
    expect(statementDecisions(preview).map(({ key }) => key)).toEqual([
      'guess-2',
      'guess-3',
    ])
    const on = { repayments: false, subscriptions: true }
    expect(statementDecisions(preview, on).map(({ key }) => key)).toEqual([
      'guess-2',
    ])
  })

  it('sends what « Oui » said, nothing for « Non » or once taken back', () => {
    const [subscription, repayment] = statementDecisions(preview)
    const yes = answerDecision(
      answerDecision(EMPTY_CHOICES, subscription, 'yes'),
      repayment,
      'yes',
    )
    expect(buildCommitPayload(rows, yes).rowEdits).toEqual([
      { rowIndex: 0, repays: [{ receivableId: 'r1', amountCents: 3_200 }] },
      { rowIndex: 1, recurringCadence: 'monthly' },
    ])
    const back = answerDecision(yes, repayment)
    expect(buildCommitPayload(rows, back).rowEdits).toEqual([
      { rowIndex: 1, recurringCadence: 'monthly' },
    ])
    const no = answerDecision(EMPTY_CHOICES, subscription, 'no')
    expect(buildCommitPayload(rows, no)).not.toHaveProperty('rowEdits')
  })

  it('words them', () => {
    expect(guessWords(REPAID, 3_200)).toBe('Rembourse Zinc Fictif\u00A0?')
    expect(guessWords(REPAID, -3_200)).toBe('Un remboursement à Camille\u00A0?')
    expect(guessWords(MONTHLY, -1_199)).toBe('Un abonnement\u00A0?')
  })
})

describe('what is said of a line', () => {
  it('keeps together only what can be', () => {
    const shared = withSaid(NOTHING_SAID, { share: half('camille', 'Camille') })
    const both = withSaid(shared, { cadence: 'monthly' })
    expect(both.share.people).toHaveLength(1)
    expect(both.cadence).toBe('monthly')
    expect(withSaid(both, { isOneOff: true }).cadence).toBeNull()
    const moved = withSaid(both, { counterpartAccountId: 'livret' })
    expect(moved).toEqual({
      ...NOTHING_SAID,
      counterpartAccountId: 'livret',
    })
    expect(withKind(both, 'transfer')).toEqual(NOTHING_SAID)
    expect(withKind(moved, 'expense')).toEqual(NOTHING_SAID)
  })

  it('offers what the way of the money allows', () => {
    const keys = (amountCents: number, kind: string) =>
      lineChoices({
        amountCents,
        edit: NOTHING_SAID,
        category: { name: 'Courses', kind },
        accounts: [{ id: 'livret', name: 'Livret' }],
        on: { repayments: true, subscriptions: true },
      }).map(({ key }) => key)
    expect(keys(-100, 'expense')).toEqual([
      'share',
      'subscription',
      'repayment',
      'transfer',
      'one-off',
    ])
    expect(keys(-100, 'transfer')).toEqual(['repayment', 'transfer', 'one-off'])
    expect(keys(100, 'income')).toEqual([
      'repayment',
      'refund',
      'transfer',
      'one-off',
    ])
  })

  it('says a purchase paid back as a refund', () => {
    const labels = (amountCents: number, categoryKind: string) =>
      lineTags(undefined, { amountCents, categoryKind }).map((t) => t.label)
    expect(labels(500, 'expense')).toEqual(['Remboursement'])
    expect(labels(500, 'income')).toEqual([])
    expect(labels(-500, 'expense')).toEqual([])
    expect(
      lineTags(guessedEdit(MONTHLY), {
        amountCents: -1_199,
        categoryKind: 'expense',
      }),
    ).toEqual([{ kind: 'subscription', label: 'Abonnement' }])
  })

  it('files a move by the other account', () => {
    const move = (id: string, slug: string, archivedAt: string | null) => ({
      id,
      slug,
      kind: 'transfer',
      archivedAt,
    })
    const all = [
      move('own', 'internal_transfer', null),
      move('saved', 'savings_transfer', null),
      move('invested', 'investment_transfer', '2026-01-01'),
    ]
    expect(transferCategoryId(all, { type: 'savings' })).toBe('saved')
    expect(transferCategoryId(all, { type: 'checking' })).toBe('own')
    // Archived: the first one left.
    expect(transferCategoryId(all, { type: 'brokerage' })).toBe('own')
    expect(transferCategoryId([], { type: 'checking' })).toBeNull()
  })
})

describe('repaying a share of the same statement', () => {
  const dinner = row({ index: 0, lineNumber: 2 })
  const transfer = row({ index: 1, lineNumber: 3, amountCents: 3_200 })
  const others = (edit: LineEdit) => [
    {
      ...dinner,
      label: 'Zinc Fictif',
      bookingDate: '2026-10-03',
      category: null,
      edit,
    },
  ]
  const nothingOwed = {
    direction: 'owed_to_me' as const,
    amountCents: 3_200,
    availableCents: 3_200,
    contacts: [],
    contactId: null,
    items: [],
    suggestion: [],
  }
  const shared = withSaid(NOTHING_SAID, { share: half('camille', 'Camille') })

  it('lists and suggests it, then sends it by its row', () => {
    const options = lineRepaymentOptions(nothingOwed, others(shared))
    expect(options.contacts).toEqual([
      { id: 'camille', name: 'Camille', owedCents: 3_200, matched: false },
    ])
    expect(options.contactId).toBe('camille')
    const [link] = options.suggestion
    expect(link.amountCents).toBe(3_200)

    const said = (share: LineEdit) =>
      withLineSaid(
        withLineSaid(EMPTY_CHOICES, dinner, {
          edit: share,
          categoryId: 'food',
        }),
        transfer,
        {
          edit: withSaid(NOTHING_SAID, {
            repays: [{ ...link, contactName: 'Camille', label: 'Zinc Fictif' }],
          }),
          categoryId: 'food',
        },
      )
    expect(
      buildCommitPayload([dinner, transfer], said(shared)).rowEdits,
    ).toEqual([
      {
        rowIndex: 0,
        shares: { shares: [{ contactId: 'camille', amountCents: 3_200 }] },
      },
      {
        rowIndex: 1,
        repaysRows: [{ rowIndex: 0, contactId: 'camille', amountCents: 3_200 }],
      },
    ])
    // Shared with someone else since: the repayment has nothing to repay.
    const sam = withSaid(NOTHING_SAID, { share: half('sam', 'Sam') })
    expect(buildCommitPayload([dinner, transfer], said(sam)).rowEdits).toEqual([
      expect.objectContaining({ rowIndex: 0 }),
    ])
  })

  it('leaves out what another line repays already', () => {
    const options = {
      ...nothingOwed,
      contactId: 'camille',
      contacts: [
        { id: 'camille', name: 'Camille', owedCents: 3_200, matched: true },
      ],
      items: [
        {
          id: 'r1',
          label: 'Concert Fictif',
          bookingDate: '2026-09-20',
          leftCents: 3_200,
          category: null,
        },
      ],
      suggestion: [{ receivableId: 'r1', amountCents: 3_200 }],
    }
    const free = lineRepaymentOptions(options, [])
    expect(free.suggestion).toEqual(options.suggestion)
    const taken = lineRepaymentOptions(options, others(guessedEdit(REPAID)))
    expect(taken.items).toEqual([])
    expect(taken.suggestion).toEqual([])
  })
})
