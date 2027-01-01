import type { TransactionDto } from '#/transactions'
import type {
  MergeBlock,
  MergeChoiceDto,
  MergeConflictField,
  MergePreviewDto,
  MergeSide,
  MergeValueDto,
} from './transaction-merge.dto'

/**
 * What a bank row takes from the expected charge it replaces, field by
 * field: pure, no I/O. Used by the preview and, again, by the merge.
 */

/** One side of a merge. */
export interface MergeRow extends TransactionDto {
  /** The name of the envelope it is attached to. */
  envelopeName: string | null
  /** The estimate line it paid (#940). */
  lineLabel: string | null
}

export type Compared = Pick<
  MergePreviewDto,
  'takes' | 'conflicts' | 'blockedBy'
>

const value = (fields: Partial<MergeValueDto>): MergeValueDto => ({
  text: null,
  amountCents: null,
  repaidCents: null,
  direction: null,
  color: null,
  icon: null,
  ...fields,
})

const settled = (row: MergeRow) =>
  row.shares.some((s) => s.repaidCents > 0 || s.forgivenCents > 0)

const READ: Record<MergeConflictField, (row: MergeRow) => MergeValueDto[]> = {
  category: (row) =>
    row.splits.length > 0
      ? row.splits.map((part) =>
          value({
            text: part.category.name,
            amountCents: Math.abs(part.amountCents),
            color: part.category.color,
            icon: part.category.icon,
          }),
        )
      : row.category
        ? [
            value({
              text: row.category.name,
              color: row.category.color,
              icon: row.category.icon,
            }),
          ]
        : [],
  note: (row) => (row.note ? [value({ text: row.note })] : []),
  shares: (row) =>
    row.shares.map((share) =>
      value({
        text: share.contactName,
        amountCents: share.amountCents,
        repaidCents: share.repaidCents,
        direction: share.direction,
      }),
    ),
  envelope: (row) => [
    ...(row.envelopeId === null
      ? []
      : [
          value({
            text: row.envelopeName,
            amountCents: row.envelopeAmountCents,
          }),
        ]),
    ...(row.lineLabel === null ? [] : [value({ text: row.lineLabel })]),
  ],
  receipt: (row) => (row.receiptId === null ? [] : [value({})]),
}

/** What makes two values the same, whatever was repaid of them. */
const IDENTITY: Record<MergeConflictField, (row: MergeRow) => unknown[]> = {
  category: (row) =>
    row.splits.length > 0
      ? row.splits.map((part) => `${part.categoryId} ${part.amountCents}`)
      : [row.categoryId],
  note: (row) => [row.note],
  shares: (row) =>
    row.shares.map((s) => `${s.contactId} ${s.direction} ${s.amountCents}`),
  envelope: (row) => [row.envelopeId, row.envelopeAmountCents, row.lineLabel],
  receipt: (row) => [row.receiptId],
}

const same = (
  field: MergeConflictField,
  expected: MergeRow,
  bank: MergeRow,
): boolean => {
  const key = (row: MergeRow) => JSON.stringify(IDENTITY[field](row).sort())
  return key(expected) === key(bank)
}

/** Whose value is kept; `ask` when both have one and they differ. */
export type Sides = Record<MergeConflictField, MergeSide | 'ask'>

function sideOf(
  field: MergeConflictField,
  expected: MergeRow,
  bank: MergeRow,
): MergeSide | 'ask' {
  if (READ[field](expected).length === 0) return 'bank'
  if (READ[field](bank).length === 0) return 'expected'
  return same(field, expected, bank) ? 'bank' : 'ask'
}

/**
 * Whose value is kept, field by field. A share already repaid or let go is
 * never dropped (#438): its side wins. A share on a split belongs to one of
 * its parts, so the category and its split then follow the shares.
 */
export function sidesOf(
  expected: MergeRow,
  bank: MergeRow,
  choices: readonly MergeChoiceDto[] = [],
): Sides {
  const chosen = new Map(choices.map((c) => [c.field, c.keep]))
  const pick = (field: MergeConflictField) => {
    const side = sideOf(field, expected, bank)
    return side === 'ask' ? (chosen.get(field) ?? 'ask') : side
  }
  const shares = settled(expected)
    ? 'expected'
    : settled(bank)
      ? 'bank'
      : pick('shares')
  return {
    category: sharesRuleCategory(expected, bank) ? shares : pick('category'),
    note: pick('note'),
    shares,
    envelope: pick('envelope'),
    receipt: pick('receipt'),
  }
}

/** Shares and a split together: the category is not chosen apart. */
const sharesRuleCategory = (expected: MergeRow, bank: MergeRow) =>
  (expected.splits.length > 0 || bank.splits.length > 0) &&
  (expected.shares.length > 0 || bank.shares.length > 0)

/** The fields taken or asked about, in the order the screens list them. */
export function compare(
  expected: MergeRow,
  bank: MergeRow,
  monthClosed: boolean,
): Compared {
  const sides = sidesOf(expected, bank)
  const takes: Compared['takes'] = []
  const conflicts: Compared['conflicts'] = []
  const look = (field: MergeConflictField) => {
    const values = READ[field](expected)
    if (sides[field] === 'expected') {
      if (!same(field, expected, bank)) takes.push({ field, values })
      else if (field === 'shares' && settled(expected)) {
        // The very same share, with what was already repaid of it.
        takes.push({ field, values })
      }
    }
    if (sides[field] !== 'ask') return
    if (field === 'category' && sharesRuleCategory(expected, bank)) return
    conflicts.push({ field, expected: values, bank: READ[field](bank) })
  }
  look('category')
  look('note')
  look('shares')
  const item = expected.recurringItem
  if (item && bank.recurringItem?.id !== item.id) {
    takes.push({ field: 'subscription', values: [value({ text: item.name })] })
  }
  look('envelope')
  look('receipt')
  if (expected.isOneOff && !bank.isOneOff) {
    takes.push({ field: 'one_off', values: [value({})] })
  }
  return { takes, conflicts, blockedBy: blockOf(expected, bank, monthClosed) }
}

function blockOf(
  expected: MergeRow,
  bank: MergeRow,
  monthClosed: boolean,
): MergeBlock | null {
  if (monthClosed) return 'month_closed'
  return settled(expected) && settled(bank) ? 'both_settled' : null
}
