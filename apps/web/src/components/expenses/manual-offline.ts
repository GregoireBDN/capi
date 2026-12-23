import { toast } from 'sonner'
import { isOffline, onOfflinePage } from '#/lib/network-error'
import { editEntry, keepEntry, newEntryKey } from '#/lib/offline/queue'
import type { PendingEntry, PendingFields } from '#/lib/offline/queue'
import { unreachable } from '#/lib/offline/send'
import { addManual } from './manual-create'
import type { ManualAdd, ManualAdded } from './manual-create'

/**
 * « Ajouter » without a connection (#1294): an expense or income of the
 * owner's own is kept on the phone (`lib/offline/`) and sent later. The rest
 * takes several API calls, so it needs the connection.
 */

/** What only works with a connection, in a sentence for the user. */
export class NeedsConnectionError extends Error {
  override name = 'NeedsConnectionError'
}

/** Kept on the phone instead of added. */
export const KEPT = 'kept'

function needsConnection(add: ManualAdd, hasReceipt: boolean): string | null {
  if (add.transferTo) return 'Un virement'
  if (add.paidBy || add.share) return 'Le partage'
  if (hasReceipt) return 'Le justificatif'
  return null
}

function pendingFields(add: ManualAdd): PendingFields {
  return {
    amountCents: add.amountCents,
    kind: add.kind,
    direction: add.direction,
    categoryId: add.categoryId || null,
    bookingDate: add.date,
    label: add.label.trim() || null,
    accountId: add.accountId,
    isOneOff: add.isOneOff,
    note: add.note.trim() || null,
  }
}

function assertKeepable(add: ManualAdd, hasReceipt: boolean) {
  const what = needsConnection(add, hasReceipt)
  if (what) throw new NeedsConnectionError(`${what} a besoin de la connexion.`)
}

/**
 * Adds, or keeps for later when the server cannot be reached. The first try
 * carries the entry's key: if only its answer was lost, sending it again
 * writes nothing more.
 */
export async function addOrKeep(
  add: ManualAdd,
  hasReceipt: boolean,
): Promise<ManualAdded | typeof KEPT> {
  if (isOffline()) {
    assertKeepable(add, hasReceipt)
    await keepEntry(newEntryKey(), pendingFields(add), { sent: false })
    return KEPT
  }
  if (needsConnection(add, hasReceipt)) return addManual(add)
  const key = newEntryKey()
  try {
    return await addManual(add, key)
  } catch (error) {
    if (!unreachable(error)) throw error
    await keepEntry(key, pendingFields(add), { sent: true })
    return KEPT
  }
}

/** Saves the correction of an entry still on the phone. */
export async function correctPending(
  pending: PendingEntry,
  add: ManualAdd,
  hasReceipt: boolean,
): Promise<typeof KEPT> {
  assertKeepable(add, hasReceipt)
  await editEntry(pending.id, pendingFields(add))
  return KEPT
}

export function announceKept() {
  // There, « En attente » shows it as the sheet closes (#1295).
  if (onOfflinePage()) return
  toast.success('Gardée sur ce téléphone', {
    description: 'Envoyée dès que Capi retrouve la connexion.',
  })
}
