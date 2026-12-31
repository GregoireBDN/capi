import { describe, expect, it } from 'vitest'
import { editSharing, withShare } from './edit-sharing'
import { editBody, editDraftOf, undoBody } from './transaction-draft'
import type { DraftRow, EditDraft } from './transaction-draft'
import { fieldsOf } from './transaction-edit'
import type { EditFields } from './transaction-edit'

/** A whole transaction as the API gives it: more than the draft reads. */
type More<T> = T & Record<string, unknown>
type TransactionDto = More<
  Omit<DraftRow, 'category' | 'shares' | 'recurringItem'> & {
    category: More<NonNullable<DraftRow['category']>> | null
    shares: More<DraftRow['shares'][number]>[]
    recurringItem: More<NonNullable<DraftRow['recurringItem']>> | null
  }
>

/** Synthetic data only. */
const ACCOUNT = 'a0000000-0000-4000-8000-000000000001'
const SAVINGS = 'a0000000-0000-4000-8000-000000000002'
const OUTINGS = 'c0000000-0000-4000-8000-000000000001'
const GROCERIES = 'c0000000-0000-4000-8000-000000000002'
const ALEX = 'd0000000-0000-4000-8000-000000000001'
const RULE = 'e0000000-0000-4000-8000-000000000001'

const base: TransactionDto = {
  id: 't0000000-0000-4000-8000-000000000001',
  accountId: ACCOUNT,
  accountName: 'Compte test',
  paidByContactId: null,
  paidByContactName: null,
  importId: 'i0000000-0000-4000-8000-000000000001',
  bookingDate: '2026-11-08',
  valueDate: null,
  amountCents: -6_000,
  rawLabel: 'CB CONCERT FICTIF',
  merchant: null,
  kind: 'expense',
  counterpartAccountId: null,
  counterpartAccountName: null,
  categoryId: GROCERIES,
  category: {
    id: GROCERIES,
    name: 'Courses',
    slug: 'groceries',
    kind: 'expense',
    icon: null,
    color: null,
  },
  ruleId: RULE,
  needsReview: false,
  isOneOff: false,
  justForMe: false,
  note: null,
  manual: false,
  expectedRecurringItemId: null,
  expectedOn: null,
  prepaidItemId: null,
  prepaidTermMonths: null,
  receiptId: null,
  recurringItem: null,
  envelopeId: null,
  envelopeAmountCents: null,
  originalAmountCents: null,
  originalBookingDate: null,
  splits: [],
  shares: [],
  repayments: [],
  createdAt: '2026-11-08T00:00:00.000Z',
  updatedAt: '2026-11-08T00:00:00.000Z',
}

/** `editBody` of `item` after `fields` and `draft` changed. */
function bodyOf(
  item: TransactionDto,
  fields: Partial<EditFields> = {},
  draft: Partial<EditDraft> = {},
) {
  const was = fieldsOf(item)
  const initial = editDraftOf(item)
  return editBody({
    item,
    was,
    fields: { ...was, ...fields },
    initial,
    draft: { ...initial, ...draft },
  })
}

describe('editBody (#435)', () => {
  it('is empty while nothing changed', () => {
    expect(bodyOf(base)).toEqual({})
    expect(bodyOf({ ...base, manual: true, importId: null })).toEqual({})
  })

  it('sends a bank row’s category, flags and note as one set of changes', () => {
    expect(
      bodyOf(base, {
        categoryId: OUTINGS,
        isOneOff: true,
        needsReview: true,
        note: ' Concert ',
      }),
    ).toEqual({
      changes: {
        categoryId: OUTINGS,
        isOneOff: true,
        needsReview: true,
        note: 'Concert',
      },
    })
    // « Sans catégorie » with the kind chosen (#368).
    expect(bodyOf(base, { categoryId: '', kind: 'transfer' })).toEqual({
      changes: { categoryId: null, kind: 'transfer' },
    })
  })

  it('sends a manual row’s fields, its review flag beside them', () => {
    const manual = { ...base, manual: true, importId: null }
    expect(
      bodyOf(manual, { amount: '65,5', date: '2026-11-07', needsReview: true }),
    ).toEqual({
      manual: {
        amountCents: 6_550,
        direction: 'out',
        bookingDate: '2026-11-07',
      },
      changes: { needsReview: true },
    })
  })

  it('sends a transfer’s other account only while it stays a transfer', () => {
    const transfer = {
      ...base,
      kind: 'transfer' as const,
      categoryId: null,
      category: null,
    }
    expect(bodyOf(transfer, {}, { counterpartAccountId: SAVINGS })).toEqual({
      changes: { counterpartAccountId: SAVINGS },
    })
    expect(
      bodyOf(
        transfer,
        { kind: 'expense', categoryId: GROCERIES },
        { counterpartAccountId: SAVINGS },
      ),
    ).toEqual({ changes: { categoryId: GROCERIES } })
  })

  it('sends the split, its end, the prepaid term, the bank values', () => {
    const parts = [
      { categoryId: GROCERIES, amountCents: -4_000 },
      { categoryId: OUTINGS, amountCents: -2_000 },
    ]
    // Typed as text, sent in signed cents; « 40,00 » is still 40 €.
    expect(
      bodyOf(
        base,
        {},
        {
          splits: [
            { categoryId: GROCERIES, amount: '40' },
            { categoryId: OUTINGS, amount: '20' },
          ],
        },
      ),
    ).toEqual({ split: { parts } })
    const split = {
      ...base,
      splits: parts.map((part, index) => ({
        ...part,
        id: `s${index}`,
        kind: 'expense' as const,
        category: base.category!,
      })),
    }
    expect(bodyOf(split, {}, { splits: [] })).toEqual({ split: null })
    expect(bodyOf(base, {}, { prepaidTermMonths: 12 })).toEqual({
      prepaidTermMonths: 12,
    })
    expect(bodyOf(base, {}, { recurringCadence: 'monthly' })).toEqual({
      recurringCadence: 'monthly',
    })
    expect(bodyOf(base, {}, { restoreBank: true })).toEqual({
      restoreBankValues: true,
    })
  })

  it('sends the shares when they change, following an amount split in half', () => {
    const shared: TransactionDto = {
      ...base,
      manual: true,
      importId: null,
      shares: [
        {
          id: 'r1',
          direction: 'owed_to_me',
          contactId: ALEX,
          contactName: 'Alex',
          origin: 'manual',
          splitId: null,
          amountCents: 3_000,
          repaidCents: 0,
          forgivenCents: 0,
          billCents: null,
          state: 'open',
        },
      ],
    }
    // Half of 60 €: unchanged.
    expect(bodyOf(shared)).toEqual({})
    // Half of 80 € once the amount changes.
    expect(bodyOf(shared, { amount: '80' })).toEqual({
      manual: { amountCents: 8_000, direction: 'out' },
      shares: { shares: [{ contactId: ALEX, amountCents: 4_000 }] },
    })
    // Nobody any more.
    expect(bodyOf(shared, {}, { sharedBy: 'mine' })).toEqual({
      shares: { shares: [] },
    })
  })

  it('shares an income: her half of the housing benefit (#950)', () => {
    const benefit: TransactionDto = {
      ...base,
      amountCents: 37_300,
      kind: 'income',
      rawLabel: 'VIR CAF FICTIVE',
      shares: [
        {
          id: 'r2',
          direction: 'i_owe',
          contactId: ALEX,
          contactName: 'Alex',
          origin: 'manual',
          splitId: null,
          amountCents: 18_650,
          repaidCents: 0,
          forgivenCents: 0,
          billCents: null,
          state: 'open',
        },
      ],
    }
    const draft = editDraftOf(benefit)
    expect(draft.share).toMatchObject({
      people: [{ contactId: ALEX, name: 'Alex' }],
      mode: 'half',
    })
    expect(bodyOf(benefit)).toEqual({})
    expect(bodyOf(benefit, {}, { sharedBy: 'mine' })).toEqual({
      shares: { shares: [] },
    })
  })

  describe('shared by its category (#1879)', () => {
    const share = (origin: string, amountCents: number) => ({
      id: 'r3',
      direction: 'owed_to_me',
      contactId: ALEX,
      contactName: 'Alex',
      origin,
      splitId: null,
      amountCents,
      repaidCents: 0,
      forgivenCents: 0,
      billCents: null,
      state: 'open',
    })
    const byCategory = { ...base, shares: [share('category', 2_400)] }
    const byHand = { ...base, shares: [share('manual', 2_000)] }
    const mine = { ...base, justForMe: true }
    const half = {
      people: [{ contactId: ALEX, name: 'Alex' }],
      mode: 'half' as const,
      texts: [],
    }

    it('leaves the category to do it, whatever the amount becomes', () => {
      expect(editDraftOf(byCategory).sharedBy).toBe('category')
      const manual = { ...byCategory, manual: true }
      expect(bodyOf(manual, { amount: '80' })).toEqual({
        manual: { amountCents: 8_000, direction: 'out' },
      })
    })

    it('sends « Juste pour moi », and back to the category', () => {
      expect(bodyOf(base, {}, { sharedBy: 'mine' })).toEqual({
        changes: { justForMe: true },
      })
      // Taking its shares off says it already.
      expect(bodyOf(byCategory, {}, { sharedBy: 'mine' })).toEqual({
        shares: { shares: [] },
      })
      expect(
        bodyOf(mine, { note: 'Fictive' }, { sharedBy: 'category' }),
      ).toEqual({ changes: { note: 'Fictive', justForMe: false } })
      expect(bodyOf(byHand, {}, { sharedBy: 'category' })).toEqual({
        changes: { justForMe: false },
        shares: { shares: [] },
      })
    })

    it('sends the parts chosen by hand, even those of the category', () => {
      expect(bodyOf(byCategory, {}, { sharedBy: 'hand', share: half })).toEqual(
        {
          shares: { shares: [{ contactId: ALEX, amountCents: 3_000 }] },
        },
      )
      expect(bodyOf(byCategory, {}, { sharedBy: 'hand' })).toEqual({
        shares: { shares: [{ contactId: ALEX, amountCents: 2_400 }] },
      })
    })

    it('undoes each to who decided before', () => {
      expect(undoBody(byCategory, { shares: { shares: [] } }, mine)).toEqual({
        changes: { justForMe: false },
        shares: { shares: [] },
      })
      expect(
        undoBody(mine, { changes: { justForMe: false } }, byCategory),
      ).toEqual({ changes: { justForMe: true }, shares: { shares: [] } })
      expect(undoBody(byHand, { shares: { shares: [] } }, mine)).toEqual({
        shares: { shares: [{ contactId: ALEX, amountCents: 2_000 }] },
      })
    })

    it('shows what the category makes of the expense as edited', () => {
      const shared = [
        {
          category: { id: GROCERIES },
          parts: [
            {
              contactId: ALEX,
              contactName: 'Alex',
              bps: 5_000,
              usual: true,
              from: '2026-11-01',
            },
          ],
          ownBps: 5_000,
        },
      ]
      const draft = editDraftOf(byCategory)
      // As it was made (40 %), while nothing changes.
      expect(
        editSharing(draft, { saved: byCategory, edited: byCategory }, shared),
      ).toMatchObject({
        by: 'category',
        share: { texts: ['24'] },
      })
      const edited = { ...byCategory, amountCents: -8_000 }
      expect(
        editSharing(draft, { saved: byCategory, edited: edited }, shared).share,
      ).toMatchObject({ texts: ['40'] })
      const elsewhere = { ...byCategory, categoryId: OUTINGS }
      expect(
        editSharing(draft, { saved: byCategory, edited: elsewhere }, shared),
      ).toMatchObject({
        usual: null,
        share: { people: [] },
      })
      // Before it was shared.
      const before = { ...byCategory, bookingDate: '2026-10-31' }
      expect(
        editSharing(draft, { saved: byCategory, edited: before }, shared).usual,
      ).toBeNull()
      // A part of a split one.
      const splits = [
        { categoryId: GROCERIES, amount: '20' },
        { categoryId: OUTINGS, amount: '40' },
      ]
      expect(
        editSharing(
          { ...draft, splits },
          { saved: byCategory, edited: byCategory },
          shared,
        ).share,
      ).toMatchObject({ texts: ['10'] })
    })

    it('keeps nobody as « Juste pour moi » where someone would come back', () => {
      const nobody = { people: [], mode: 'equal' as const, texts: [] }
      const by = (item: TransactionDto, usual: typeof half | null) =>
        withShare(editDraftOf(item), nobody, { usual, saved: item }).sharedBy
      expect(by(byCategory, half)).toBe('mine')
      expect(by(byHand, null)).toBe('mine')
      expect(by(base, half)).toBe('mine')
      expect(by(base, null)).toBe('category')
      expect(
        withShare(editDraftOf(base), half, { usual: null, saved: base })
          .sharedBy,
      ).toBe('hand')
    })
  })

  it('sends the repayments to unlink and to link', () => {
    expect(
      bodyOf(
        base,
        {},
        {
          repayment: {
            unlinkAdvances: [],
            advance: null,
            unlink: ['p1'],
            link: {
              items: [
                {
                  receivableId: 'r2',
                  amountCents: 1_500,
                  contactName: 'Alex',
                  label: 'Ciné',
                },
              ],
            },
          },
        },
      ),
    ).toEqual({
      repayments: {
        unlink: ['p1'],
        link: { items: [{ receivableId: 'r2', amountCents: 1_500 }] },
      },
    })
  })
})

describe('undoBody (#435)', () => {
  it('puts back what the save changed, a rule’s category with its rule', () => {
    const saved = { ...base, categoryId: OUTINGS, ruleId: null, note: 'x' }
    expect(
      undoBody(base, { changes: { categoryId: OUTINGS, note: 'x' } }, saved),
    ).toEqual({
      changes: {
        categoryId: GROCERIES,
        ruleId: RULE,
        needsReview: false,
        note: '',
      },
    })
  })

  it('puts back a manual row’s fields and its split', () => {
    const manual = { ...base, manual: true, importId: null, ruleId: null }
    expect(
      undoBody(
        manual,
        { manual: { amountCents: 7_000, direction: 'out', label: 'Autre' } },
        manual,
      ),
    ).toEqual({
      manual: { amountCents: 6_000, direction: 'out', label: base.rawLabel },
    })
    const parts = [
      { categoryId: GROCERIES, amountCents: -4_000 },
      { categoryId: OUTINGS, amountCents: -2_000 },
    ]
    // A new split filed it in its largest part's category: both put back.
    expect(undoBody(manual, { split: { parts } }, manual)).toEqual({
      changes: { categoryId: GROCERIES, needsReview: false },
      split: null,
    })
  })

  it('links back what was unlinked and unlinks what was linked', () => {
    const repayment = {
      id: 'p1',
      receivableId: 'r1',
      direction: 'owed_to_me' as const,
      contactId: ALEX,
      contactName: 'Alex',
      splitId: null,
      amountCents: 1_000,
    }
    const before = { ...base, amountCents: 2_000, repayments: [repayment] }
    const after = {
      ...before,
      repayments: [{ ...repayment, id: 'p2', receivableId: 'r2' }],
    }
    expect(
      undoBody(
        before,
        {
          repayments: {
            unlink: ['p1'],
            link: { items: [{ receivableId: 'r2', amountCents: 1_000 }] },
          },
        },
        after,
      ),
    ).toEqual({
      repayments: {
        unlink: ['p2'],
        link: { items: [{ receivableId: 'r1', amountCents: 1_000 }] },
      },
    })
  })

  it('cannot undo the bank values put back or a prepaid item declared', () => {
    expect(undoBody(base, { restoreBankValues: true }, base)).toBeNull()
    expect(undoBody(base, { prepaidTermMonths: 12 }, base)).toBeNull()
    // Following a series has no undo; stopping does (#784).
    expect(undoBody(base, { recurringCadence: 'monthly' }, base)).toBeNull()
    const followed: TransactionDto = {
      ...base,
      recurringItem: { id: 'ri1', name: 'PayPal', cadence: 'monthly' },
    }
    expect(undoBody(followed, { recurringCadence: null }, base)).toEqual({
      recurringCadence: 'monthly',
    })
    const prepaid = { ...base, prepaidItemId: 'x', prepaidTermMonths: 12 }
    expect(undoBody(prepaid, { prepaidTermMonths: 24 }, prepaid)).toEqual({
      prepaidTermMonths: 12,
    })
  })
})
