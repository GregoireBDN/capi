import type { QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { transactionsControllerUpdate } from '#/api'
import type {
  MoneyDirection,
  TransactionDto,
  TransactionKind,
} from '#/api/types.gen'
import {
  createDebt,
  personRef,
  removeReceivable,
  replaceShares,
  sharesOf,
} from '#/components/owed'
import type { Person, ShareDraft } from '#/components/owed'
import { formatCents } from '#/lib/money'
import { UNDO_TOAST_MS } from './manual-steps'
import {
  afterManualExpenseChanged,
  createManualExpense,
  deleteManualExpense,
} from './queries'
import { updateManualExpense } from '#/components/transactions'

/**
 * Adding a transaction from `ManualTransactionSheet`: an expense, income
 * or transfer entered by hand, one someone else paid, or one shared, and
 * the toast that undoes it.
 */

/** What the sheet adds. */
export interface ManualAdd {
  amountCents: number
  kind: TransactionKind
  direction: MoneyDirection
  categoryId: string
  date: string
  label: string
  accountId: string
  isOneOff: boolean
  note: string
  /** Someone else paid (#398): the owner's part, owed to them. */
  paidBy: { payer: Person; partCents: number } | null
  /** Adding a transfer (#398): the account it goes to, and whether it is a cash one. */
  transferTo: { accountId: string; transactional: boolean } | null
  /** Shared with contacts (#398). */
  share: ShareDraft | null
}

/** What was added: the row shown, and every row the undo deletes. */
export interface ManualAdded {
  saved: TransactionDto
  sides: string[]
}

/** Links a transfer to the owner's other account (#296). */
async function linkCounterpart(id: string, counterpartAccountId: string) {
  const { data } = await transactionsControllerUpdate({
    path: { id },
    body: { counterpartAccountId },
    throwOnError: false,
  })
  if (!data) throw new Error('Le virement n’a pas pu être lié.')
}

/** The fields every row added carries. */
function commonBody(add: ManualAdd) {
  return {
    amountCents: add.amountCents,
    kind: add.kind,
    categoryId: add.categoryId || null,
    bookingDate: add.date,
    label: add.label.trim() || null,
    isOneOff: add.isOneOff,
    note: add.note.trim() || null,
  }
}

/**
 * A transfer (#398): out of « Depuis », linked to « Vers »; and when
 * « Vers » is a cash account too, its own side, coming in, linked back, so
 * both balances move (each replaced by its bank row later).
 */
async function addTransfer(
  add: ManualAdd,
  to: { accountId: string; transactional: boolean },
): Promise<ManualAdded> {
  const common = commonBody(add)
  const out = await createManualExpense({
    ...common,
    direction: 'out',
    accountId: add.accountId,
  })
  await linkCounterpart(out.id, to.accountId)
  if (!to.transactional) return { saved: out, sides: [out.id] }
  const back = await createManualExpense({
    ...common,
    direction: 'in',
    accountId: to.accountId,
  })
  await linkCounterpart(back.id, add.accountId)
  return { saved: out, sides: [out.id, back.id] }
}

/**
 * Someone else paid (#398): the owner's part, owed to them, without an
 * account (« Quelqu’un a payé pour moi », #359).
 */
async function addPaidByOther(
  add: ManualAdd,
  { payer, partCents }: { payer: Person; partCents: number },
): Promise<ManualAdded> {
  const created = await createDebt({
    ...personRef(payer),
    billCents: add.amountCents,
    partCents,
    categoryId: add.categoryId,
    bookingDate: add.date,
    ...(add.label.trim() ? { label: add.label.trim() } : {}),
    ...(add.note.trim() ? { note: add.note.trim() } : {}),
  })
  if (add.isOneOff) {
    await updateManualExpense(created.id, { isOneOff: add.isOneOff })
  }
  return { saved: created, sides: [created.id] }
}

/**
 * Adds what the sheet holds. `key` names a plain addition, so that sent
 * again (its answer lost) it is written once (#1294).
 */
export async function addManual(
  add: ManualAdd,
  key?: string,
): Promise<ManualAdded> {
  if (add.paidBy) return addPaidByOther(add, add.paidBy)
  if (add.transferTo) return addTransfer(add, add.transferTo)
  const created = await createManualExpense({
    ...commonBody(add),
    direction: add.direction,
    accountId: add.accountId,
    key,
  })
  // Shared: who owes the owner what, on the expense just made.
  if (add.share) {
    await replaceShares(created.id, {
      shares: sharesOf(add.share, add.amountCents),
    })
  }
  return { saved: created, sides: [created.id] }
}

/** A success toast whose « Annuler » runs `undo`. */
export function undoToast(
  queryClient: QueryClient,
  message: string,
  undo: () => Promise<unknown>,
) {
  toast.success(message, {
    duration: UNDO_TOAST_MS,
    action: {
      label: 'Annuler',
      onClick: () =>
        void undo()
          .then(() => afterManualExpenseChanged(queryClient))
          .catch(() => toast.error('Impossible d’annuler la modification.')),
    },
  })
}

/** What the toast of an addition says. */
interface AddedWords {
  /** A transfer's two accounts. */
  from?: string
  to?: string
  /** Who shares it (« Camille, Sam »). */
  sharedNames: string
}

/** Says what was added, with « Annuler ». */
export function announceAdded(
  queryClient: QueryClient,
  { add, added }: { add: ManualAdd; added: ManualAdded },
  words: AddedWords,
) {
  const { saved, sides } = added
  if (add.transferTo) {
    undoToast(
      queryClient,
      `Virement ajouté : ${formatCents(Math.abs(saved.amountCents))} de ${words.from ?? '…'} vers ${words.to ?? '…'}`,
      () => Promise.all(sides.map((side) => deleteManualExpense(side))),
    )
    return
  }
  if (add.paidBy) {
    const debt = saved.shares.find((s) => s.direction === 'i_owe')
    // Removing what the owner owes removes its expense too.
    undoToast(
      queryClient,
      `Vous devez ${formatCents(add.paidBy.partCents)} à ${add.paidBy.payer.name}`,
      () => (debt ? removeReceivable(debt.id) : deleteManualExpense(saved.id)),
    )
    return
  }
  const shared = add.share !== null
  undoToast(
    queryClient,
    `Opération ajoutée : ${formatCents(saved.amountCents)}${
      saved.category ? ` en ${saved.category.name}` : ''
    }${shared ? `, partagée avec ${words.sharedNames}` : ''}`,
    async () => {
      if (shared) await replaceShares(saved.id, { shares: [] })
      await deleteManualExpense(saved.id)
    },
  )
}
