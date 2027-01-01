import { typedCents } from '@capi/shared/amounts'
import {
  MEAL_VOUCHER_CATEGORY_SLUG,
  MEAL_VOUCHER_DAILY_CAP_CENTS,
} from '@capi/shared/manual-entry'
import { nextMonthDay } from '@capi/shared/monthly-charges'
import { addedSharing, usualShareOf } from '@capi/shared/category-sharing'
import { myPartCents, shareValid } from '@capi/shared/shares'
import type { SharedCategory } from '@capi/shared/usual-share'
import type { AccountDto, CategoryDto } from '#/api/types.gen'
import { accountsOf } from './draft'
import type { Draft } from './draft'
import type { Adding } from './save'

/** What the server says, that a draft is read with. */
export interface Lists {
  categories: CategoryDto[]
  accounts: AccountDto[]
  /** The shared expenses module is on. */
  sharedOn: boolean
  /** What the meal-voucher card already paid on the draft's day. */
  voucherPaidCents: number
  /** The categories always shared with someone (#1879). */
  sharedCategories: readonly SharedCategory[]
}

/** A card that cannot pay more than `leftCents`: its day's cap, or what it holds. */
export interface CardLimit {
  capCents: number
  paidCents: number
  /** The day's cap of meal vouchers, else what is left on a gift card. */
  daily: boolean
}

function cardLimit(
  draft: Draft,
  account: AccountDto | undefined,
  paidCents: number,
): CardLimit | null {
  if (draft.kind !== 'expense' || draft.direction !== 'out') return null
  if (account?.type === 'meal_voucher')
    return { capCents: MEAL_VOUCHER_DAILY_CAP_CENTS, paidCents, daily: true }
  if (account?.type === 'gift_card')
    return {
      capCents: Math.max(account.balanceCents ?? 0, 0),
      paidCents: 0,
      daily: false,
    }
  return null
}

/** Who paid and who owes what, when the entry can be shared at all. */
function readShare(
  draft: Draft,
  { sharedOn, sharedCategories }: Lists,
  cents: number,
) {
  const canShare =
    sharedOn && draft.kind === 'expense' && draft.direction === 'out'
  const payer = canShare ? draft.payer : null
  const sharing = canShare && !payer && draft.share.people.length > 0
  const myPart = myPartCents(cents, draft.partPeople, draft.partTyped)
  const monthly = payer !== null && draft.monthly
  const { categoryId, date } = draft
  const usual =
    canShare && !payer
      ? usualShareOf(
          sharedCategories,
          [{ categoryId, amountCents: cents }],
          date,
        )
      : null
  return {
    canShare,
    payer,
    sharing,
    /** Who shares it, whoever decided (#1879). */
    split: addedSharing(usual, draft),
    myPart,
    shareError: payer
      ? myPart <= 0 || myPart > cents
      : sharing && !shareValid(draft.share, cents),
    /** What « Chaque mois » leaves out: Capi writes each debt. */
    monthly,
    later: monthly && draft.startsNext ? nextMonthDay(draft.date) : undefined,
  }
}

/**
 * An expense needs a category; an income may wait in « À revoir », once that
 * was chosen (never by default); a transfer needs none.
 */
function lacksCategory(draft: Draft, category: CategoryDto | undefined) {
  if (draft.kind === 'expense') return !category
  return draft.kind === 'income' && !draft.picked
}

/** Everything the panel works out from its draft: pure, tested without it. */
export function readEntry(draft: Draft, lists: Lists) {
  const category = lists.categories.find(({ id }) => id === draft.categoryId)
  const places = accountsOf(lists.accounts, draft, category)
  const cents = typedCents(draft.amount) ?? 0
  const transfer = draft.kind === 'transfer'
  const share = readShare(draft, lists, cents)
  const { payer } = share
  const limit = payer
    ? null
    : cardLimit(draft, places.account, lists.voucherPaidCents)
  const over =
    limit !== null && cents > Math.max(limit.capCents - limit.paidCents, 0)
  const categoryMissing = lacksCategory(draft, category)
  const labelMissing = !category && !payer && draft.label.trim() === ''
  const placed = payer !== null || places.account !== undefined
  return {
    ...places,
    ...share,
    category,
    cents,
    transfer,
    limit,
    over,
    categoryMissing,
    labelMissing,
    /** Each step has what it needs. */
    ready: [
      cents > 0 && !categoryMissing,
      !over && placed && (!transfer || places.toAccount !== undefined),
      !labelMissing && !share.shareError,
    ],
  }
}

export type Entry = ReturnType<typeof readEntry>

/** The category a meal-voucher credit goes with takes its card (#298). */
export function cardFor(
  category: CategoryDto,
  accounts: AccountDto[],
): AccountDto | undefined {
  if (category.slug !== MEAL_VOUCHER_CATEGORY_SLUG) return undefined
  return accounts.find(
    ({ type, archivedAt }) => type === 'meal_voucher' && !archivedAt,
  )
}

/** What ✓ sends, once every step is ready. */
export function addingOf(draft: Draft, entry: Entry, key: string): Adding {
  const { payer, toAccount } = entry
  return {
    amountCents: entry.cents,
    kind: draft.kind,
    direction: draft.direction,
    categoryId: entry.category?.id ?? null,
    date: draft.date,
    label: draft.label,
    accountId: entry.account?.id ?? '',
    isOneOff: draft.isOneOff,
    note: draft.note,
    paidBy: payer && {
      payer,
      partCents: entry.myPart,
      monthly: draft.monthly,
      firstDay: entry.later ?? draft.date,
      later: entry.later,
    },
    transferTo:
      entry.transfer && toAccount
        ? { accountId: toAccount.id, type: toAccount.type }
        : null,
    share: entry.sharing ? draft.share : null,
    justForMe: entry.split.usual !== null && entry.split.by === 'mine',
    key,
  }
}
