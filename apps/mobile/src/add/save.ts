import { addExpense, refreshAll, removeExpense } from '#/lib/queries'
import type { TransactionDto } from '#/api/types.gen'
import { shortDay } from '#/lib/days'
import { haptic } from '#/lib/haptics'
import { isTransactional } from '@capi/shared/manual-entry'
import type { EntryKind, MoneyDirection } from '@capi/shared/manual-entry'
import { formatCents } from '@capi/shared/money'
import { personRef, sharesOf } from '@capi/shared/shares'
import type { Person, ShareDraft } from '@capi/shared/shares'
import { toast, toastFailed } from '#/ui/Toast'
import {
  createContactCharge,
  createDebt,
  linkCounterpart,
  markOneOff,
  removeReceivable,
  replaceShares,
} from './queries'

/** What ✓ adds, once everything is checked. */
export interface Adding {
  amountCents: number
  kind: EntryKind
  direction: MoneyDirection
  categoryId: string | null
  date: string
  label: string
  accountId: string
  isOneOff: boolean
  note: string
  /** Someone else paid: the owner's part, owed to them. */
  paidBy: {
    payer: Person
    partCents: number
    monthly: boolean
    /** The first debt's day. */
    firstDay: string
    /** `firstDay` when it is next month's (#1036). */
    later: string | undefined
  } | null
  /** A transfer's other account, and its name for the toast. */
  transferTo: { accountId: string; type: string } | null
  share: ShareDraft | null
  /** Kept out of a category always shared (#1879). */
  justForMe: boolean
  /** Names the addition: sent again, the API writes it once. */
  key: string
}

/** What was added: the row to speak of, and how to take it back. */
interface Added {
  /** Null for « Chaque mois »: Capi writes the debts. */
  saved: TransactionDto | null
  undo: (() => Promise<unknown>) | null
}

const common = (adding: Adding) => ({
  amountCents: adding.amountCents,
  kind: adding.kind,
  categoryId: adding.categoryId,
  bookingDate: adding.date,
  label: adding.label.trim() || null,
  isOneOff: adding.isOneOff,
  note: adding.note.trim() || null,
})

/**
 * Out of « Depuis », linked to « Vers »; and when « Vers » holds
 * transactions too, its own side coming in, linked back (#398).
 */
async function addTransfer(
  adding: Adding,
  to: NonNullable<Adding['transferTo']>,
): Promise<Added> {
  const out = await addExpense({
    ...common(adding),
    direction: 'out',
    accountId: adding.accountId,
    key: adding.key,
  })
  await linkCounterpart(out.id, to.accountId)
  const sides = [out.id]
  if (isTransactional(to)) {
    const back = await addExpense({
      ...common(adding),
      direction: 'in',
      accountId: to.accountId,
      key: `${adding.key}-in`,
    })
    await linkCounterpart(back.id, adding.accountId)
    sides.push(back.id)
  }
  return { saved: out, undo: () => Promise.all(sides.map(removeExpense)) }
}

/** The owner's part of what a contact paid, once or every month (#1027). */
async function addPaidByOther(
  adding: Adding,
  paidBy: NonNullable<Adding['paidBy']>,
): Promise<Added> {
  const label = adding.label.trim()
  const note = adding.note.trim()
  const body = {
    ...personRef(paidBy.payer),
    billCents: adding.amountCents,
    partCents: paidBy.partCents,
    categoryId: adding.categoryId ?? '',
    bookingDate: paidBy.firstDay,
    ...(label ? { label } : {}),
    ...(note && !paidBy.monthly ? { note } : {}),
  }
  if (paidBy.monthly) {
    await createContactCharge(body)
    return { saved: null, undo: null }
  }
  const saved = await createDebt(body)
  if (adding.isOneOff) await markOneOff(saved.id)
  const debt = saved.shares.find(({ direction }) => direction === 'i_owe')
  return { saved, undo: debt ? () => removeReceivable(debt.id) : null }
}

export async function add(adding: Adding): Promise<Added> {
  if (adding.paidBy) return addPaidByOther(adding, adding.paidBy)
  if (adding.transferTo) return addTransfer(adding, adding.transferTo)
  const saved = await addExpense({
    ...common(adding),
    direction: adding.direction,
    accountId: adding.accountId,
    ...(adding.justForMe && { justForMe: true }),
    key: adding.key,
  })
  const { share } = adding
  if (!share) return { saved, undo: () => removeExpense(saved.id) }
  await replaceShares(saved.id, {
    shares: sharesOf(share, adding.amountCents),
  })
  return {
    saved,
    undo: async () => {
      await replaceShares(saved.id, { shares: [] })
      await removeExpense(saved.id)
    },
  }
}

/** What the toast says of an addition. */
function wordsOf(adding: Adding, saved: TransactionDto | null): string {
  if (adding.paidBy) {
    const { payer, partCents, later } = adding.paidBy
    if (saved) return `Tu dois ${formatCents(partCents)} à ${payer.name}`
    const monthly = `${formatCents(partCents)} par mois à ${payer.name}`
    return later ? `${monthly}, dès le ${shortDay(later)}` : monthly
  }
  if (!saved) return 'Ajouté'
  const amount = adding.transferTo
    ? formatCents(Math.abs(saved.amountCents))
    : formatCents(saved.amountCents)
  const what = adding.transferTo
    ? 'Virement'
    : (saved.category?.name ?? adding.label.trim())
  // Shared by hand, or as its category always is (#1879).
  const shared = adding.share
    ? adding.share.people.map(({ name }) => name).join(', ')
    : saved.shares.map(({ contactName }) => contactName).join(', ')
  return [amount, what, shared && `avec ${shared}`].filter(Boolean).join(' · ')
}

/** Says what was added, with « Annuler » when it can be taken back. */
export function announce(adding: Adding, { saved, undo }: Added) {
  toast({
    text: wordsOf(adding, saved),
    action: undo
      ? {
          label: 'Annuler',
          run: () => {
            haptic.key()
            undo()
              .then(refreshAll)
              .catch(() => {
                haptic.refused()
                toastFailed('Impossible d’annuler')
              })
          },
        }
      : undefined,
  })
}
