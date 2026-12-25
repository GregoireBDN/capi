import { isOffline } from '#/lib/offline/mode'
import { queue } from '#/lib/offline/phone'
import { addExpense, refreshAll, removeExpense } from '#/lib/queries'
import { mayPassLater } from '#/lib/session-fetch'
import type { TransactionDto } from '#/api/types.gen'
import { shortDay } from '#/lib/days'
import { haptic } from '#/lib/haptics'
import { isTransactional } from '@capi/shared/manual-entry'
import type { EntryKind, MoneyDirection } from '@capi/shared/manual-entry'
import { formatCents } from '@capi/shared/money'
import { needsConnection, pendingFieldsOf } from '@capi/shared/offline-queue'
import { personRef, sharesOf } from '@capi/shared/shares'
import type { Person, ShareDraft } from '@capi/shared/shares'
import { toast } from '#/ui/Toast'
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
  /** Names the addition: sent again, the API writes it once. */
  key: string
}

/** What was added: the row to speak of, and how to take it back. */
interface Added {
  /** Null for « Chaque mois »: Capi writes the debts. */
  saved: TransactionDto | null
  undo: (() => Promise<unknown>) | null
  /** Kept on the phone instead: sent once the server answers (#1353). */
  kept?: boolean
}

/** What only works with a network, in a sentence for the panel. */
export class NeedsNetworkError extends Error {
  override name = 'NeedsNetworkError'
}

const KEPT: Added = { saved: null, undo: null, kept: true }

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

/** The owner's own expense or income, shared or not. */
async function addOwn(adding: Adding, once: boolean): Promise<Added> {
  const saved = await addExpense(
    {
      ...common(adding),
      direction: adding.direction,
      accountId: adding.accountId,
      key: adding.key,
    },
    once ? [] : undefined,
  )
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

/**
 * Adds, or keeps on the phone when the server cannot be reached (#1353): an
 * expense or income of the owner's own can wait, the rest takes several
 * calls. The first try carries the entry's key: if only its answer was lost,
 * sending it again writes nothing more.
 */
export async function add(
  adding: Adding,
  { offline, hasReceipt }: { offline: boolean; hasReceipt: boolean },
): Promise<Added> {
  const needs = needsConnection(adding, hasReceipt)
  if (offline) {
    if (needs) throw new NeedsNetworkError(`${needs} a besoin du réseau`)
    await queue.keep(adding.key, pendingFieldsOf(adding), false)
    return KEPT
  }
  if (adding.paidBy) return addPaidByOther(adding, adding.paidBy)
  if (adding.transferTo) return addTransfer(adding, adding.transferTo)
  if (needs) return addOwn(adding, false)
  try {
    return await addOwn(adding, true)
  } catch (error) {
    if (!mayPassLater(error)) throw error
    await queue.keep(adding.key, pendingFieldsOf(adding), true)
    return KEPT
  }
}

/** Saves the correction of an entry still on the phone. */
export async function correct(id: string, adding: Adding): Promise<Added> {
  await queue.edit(id, pendingFieldsOf(adding))
  return KEPT
}

/** What the toast says of an addition. */
function wordsOf(adding: Adding, saved: TransactionDto | null): string {
  if (adding.paidBy) {
    const { payer, partCents, later } = adding.paidBy
    const owed = `${formatCents(partCents)} à ${payer.name}`
    if (saved) return `Tu dois ${owed}`
    return later
      ? `Tu devras ${owed} chaque mois, dès le ${shortDay(later)}`
      : `Tu dois ${owed}, chaque mois`
  }
  if (!saved) return 'Ajouté'
  const amount = adding.transferTo
    ? formatCents(Math.abs(saved.amountCents))
    : formatCents(saved.amountCents)
  const what = adding.transferTo
    ? 'Virement'
    : (saved.category?.name ?? adding.label.trim())
  const shared = adding.share?.people.map(({ name }) => name).join(', ')
  return [amount, what, shared && `avec ${shared}`].filter(Boolean).join(' · ')
}

/** Says what was added, with « Annuler » when it can be taken back. */
export function announce(adding: Adding, { saved, undo, kept }: Added) {
  if (kept) {
    // Without a network, « En attente » shows it as the panel closes.
    if (!isOffline())
      toast({ text: 'Gardée sur ce téléphone, envoyée au retour du réseau' })
    return
  }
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
                toast({ text: 'Impossible d’annuler' })
              })
          },
        }
      : undefined,
  })
}
