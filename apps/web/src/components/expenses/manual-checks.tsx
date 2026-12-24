import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import type { AccountDto, TransactionDto } from '#/api/types.gen'
import { parseEurosToCents } from '@capi/shared/amounts'
import type { Repeat } from '#/components/owed'
import { isTransactional } from '#/lib/queries'
import type { ManualAdd } from './manual-create'
import { VoucherDayGauge } from './manual-fields'
import type { ManualFields } from './manual-editor-state'
import {
  MEAL_VOUCHER_DAILY_CAP_CENTS,
  voucherFitsCategory,
  voucherWhenOf,
} from './manual-steps'
import { voucherDayQuery } from './queries'
import { myPartCents, shareValid } from '@capi/shared/shares'
import type { Person, ShareDraft } from '@capi/shared/shares'

/**
 * What `ManualTransactionSheet` works out from its fields: the accounts it
 * can be on, the amount shared or paid by someone else, the meal-voucher
 * card's day. Pure, but for the card's day (a query).
 */

/**
 * The accounts offered: « Payé avec » (the card only where it pays, or
 * already chosen) and, adding a transfer (#398, the owner's request),
 * « Depuis » one of the owner's cash accounts, « Vers » any other open one.
 */
export function manualAccounts({
  fields,
  accounts,
  cashAccounts,
  toAccountId,
  editing,
  categorySlug,
}: {
  fields: ManualFields
  accounts: readonly AccountDto[]
  cashAccounts: readonly AccountDto[]
  toAccountId: string
  editing: boolean
  categorySlug: string | undefined
}) {
  const { kind, accountId } = fields
  const voucherFits = voucherFitsCategory(kind, categorySlug)
  const accountChoices = cashAccounts.filter(
    (account) =>
      account.id === accountId ||
      (account.type === 'meal_voucher'
        ? voucherFits
        : // A gift card pays for anything (#941), and takes nothing else.
          account.type !== 'gift_card' || kind === 'expense'),
  )
  const transferAdd = !editing && kind === 'transfer'
  const toChoices = accounts.filter(
    (account) =>
      !account.archivedAt &&
      account.type !== 'crypto' &&
      account.type !== 'meal_voucher' &&
      account.type !== 'gift_card' &&
      account.id !== accountId,
  )
  return {
    chosenAccount: cashAccounts.find((option) => option.id === accountId),
    accountChoices,
    transferAdd,
    toChoices,
    toAccount: toChoices.find((account) => account.id === toAccountId),
  }
}

/**
 * The amount typed, and who pays it (#398): someone else (« Payé pour
 * moi »: my part, how many we were or typed) or the owner sharing it.
 */
export function manualShare({
  amount,
  canShare,
  payer,
  share,
  part,
}: {
  amount: string
  /** Sharing while adding: only an expense paid out. */
  canShare: boolean
  payer: Person | null
  share: ShareDraft
  part: { people: number | null; typed: string }
}) {
  const typedCents = parseEurosToCents(amount) ?? 0
  const paidByOther = canShare && payer !== null
  const sharing = canShare && !paidByOther && share.people.length > 0
  const myPart = myPartCents(typedCents, part.people, part.typed)
  const shareError = paidByOther
    ? myPart <= 0 || myPart > typedCents
    : sharing && !shareValid(share, typedCents)
  return {
    typedCents,
    paidByOther,
    /** Who paid it, when someone else did. */
    otherPayer: paidByOther ? payer : null,
    sharing,
    myPart,
    shareError,
    /** Who shares it, said on its row (« Camille, Sam »). */
    sharedNames: share.people.map((person) => person.name).join(', '),
  }
}

/**
 * A payment with the meal-voucher card (#298): what it can still pay that
 * day under the 25 € cap (the day's other payments counted, this one's
 * previous version left out), shown while the amount is typed and refused
 * over it (« Ajouter » greyed out, the gauge says why).
 */
export function useVoucherDay({
  open,
  fields,
  account,
  context,
}: {
  open: boolean
  fields: ManualFields
  account: AccountDto | undefined
  context: { item?: TransactionDto; today: string; typedCents: number }
}) {
  const { item, today, typedCents } = context
  const { kind, direction, date, accountId } = fields
  const onVoucher =
    account?.type === 'meal_voucher' &&
    kind === 'expense' &&
    direction === 'out'
  const dayKey = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : today
  const voucherDay = useQuery({
    ...voucherDayQuery(accountId, dayKey),
    enabled: open && onVoucher,
  })
  const paid = (voucherDay.data ?? [])
    .filter((payment) => payment.id !== item?.id)
    .reduce((total, payment) => total + payment.cents, 0)
  const left = Math.max(0, MEAL_VOUCHER_DAILY_CAP_CENTS - paid)
  const gift = giftCardLeft({ account, fields, item })
  const voucherGauge = onVoucher
    ? voucherDay.isSuccess && (
        <VoucherDayGauge
          capCents={MEAL_VOUCHER_DAILY_CAP_CENTS}
          paidCents={paid}
          amountCents={typedCents}
          when={voucherWhenOf(dayKey, today)}
        />
      )
    : gift !== null && (
        <VoucherDayGauge
          capCents={gift}
          paidCents={0}
          amountCents={typedCents}
          title="Sur la carte"
        />
      )
  return {
    voucherDay,
    voucherOver:
      (onVoucher && typedCents > left) || (gift !== null && typedCents > gift),
    voucherGauge,
  }
}

/**
 * What a payment with a gift card may take (#941): what is left on it, this
 * payment's previous version given back. Null when it is not one.
 */
function giftCardLeft({
  account,
  fields,
  item,
}: {
  account: AccountDto | undefined
  fields: ManualFields
  item?: TransactionDto
}): number | null {
  if (account?.type !== 'gift_card') return null
  if (fields.kind !== 'expense' || fields.direction !== 'out') return null
  const own = item?.accountId === account.id ? -item.amountCents : 0
  return Math.max(0, (account.balanceCents ?? 0) + own)
}

/**
 * Adding: a new expense gets the category most used (`defaultCategoryId`),
 * and an account (the checking one first). Functional updates: the reset
 * on opening may have set a value in the same commit, which must win.
 */
export function useManualDefaults({
  active,
  kind,
  defaultCategoryId,
  cashAccounts,
  set,
}: {
  /** Open, and adding. */
  active: boolean
  kind: string
  defaultCategoryId: string | null
  cashAccounts: readonly AccountDto[]
  set: {
    categoryId: (update: (current: string) => string) => void
    accountId: (update: (current: string) => string) => void
  }
}) {
  // Other kinds may stay without a category (the review queue).
  useEffect(() => {
    if (!active || kind !== 'expense' || defaultCategoryId === null) return
    set.categoryId((current) => current || defaultCategoryId)
  }, [active, kind, defaultCategoryId])
  useEffect(() => {
    if (!active || cashAccounts.length === 0) return
    const preferred =
      cashAccounts.find((account) => account.type === 'checking') ??
      cashAccounts[0]
    set.accountId((current) => current || preferred.id)
  }, [active, cashAccounts])
}

/** What « Ajouter » adds: the fields, who paid or shares it, where it goes. */
export function manualAdding({
  fields,
  shared,
  places,
  flow,
}: {
  fields: ManualFields
  shared: ReturnType<typeof manualShare>
  places: ReturnType<typeof manualAccounts>
  flow: { toAccountId: string; share: ShareDraft; repeat: Repeat }
}): ManualAdd {
  const { kind, direction, categoryId, date, label, accountId } = fields
  const { otherPayer, myPart, sharing } = shared
  const { transferAdd, toAccount } = places
  return {
    amountCents: shared.typedCents,
    kind,
    direction,
    categoryId,
    date,
    label,
    accountId,
    isOneOff: fields.isOneOff,
    note: fields.note,
    paidBy: otherPayer
      ? { payer: otherPayer, partCents: myPart, repeat: flow.repeat }
      : null,
    transferTo: transferAdd
      ? {
          accountId: flow.toAccountId,
          transactional: toAccount !== undefined && isTransactional(toAccount),
        }
      : null,
    share: sharing ? flow.share : null,
  }
}
