import type { RecurringShareSave } from '@capi/shared/recurring-share'
import { queryOptions } from '@tanstack/react-query'
import {
  owedLinksControllerClearRecurringShare,
  owedLinksControllerSetRecurringShare,
  recurringControllerAttachCharges,
  recurringControllerChangePlan,
  recurringControllerConfirm,
  recurringControllerCreate,
  recurringControllerDetachCharges,
  recurringControllerDetect,
  recurringControllerFollow,
  recurringControllerList,
  recurringControllerRemove,
  recurringControllerUnfollowed,
  recurringControllerUpdate,
} from '#/api'
import { fileInVault } from '#/add/queries'
import type { Receipt } from '#/add/receipt'
import type {
  ChangePlanDto,
  CreateRecurringItemDto,
  DetachChargesDto,
  RecurringItemDto,
  UpdateRecurringItemDto,
} from '#/api/types.gen'
import { dataOf, queryClient, refreshAll } from '#/lib/queries'

const LIST = ['recurring'] as const

/**
 * Every item (suggested, confirmed, dismissed) with its stats. Read again
 * each time the page shows: an import or the web app changes it.
 */
export const itemsQuery = queryOptions({
  queryKey: LIST,
  queryFn: () => dataOf(recurringControllerList<true>()),
  staleTime: 0,
})

/**
 * One change of an item. The list holds it at once; the totals, the
 * forecast and what waits are read again.
 */
export async function updateItem(id: string, body: UpdateRecurringItemDto) {
  const saved = await dataOf(
    recurringControllerUpdate<true>({ path: { id }, body }),
  )
  queryClient.setQueryData<RecurringItemDto[]>(LIST, (items) =>
    items?.map((item) => (item.id === id ? saved : item)),
  )
  void refreshAll()
  return saved
}

/** « Tout confirmer »: the confident suggestions in one request. */
export async function confirmItems(ids: string[]) {
  const answer = await dataOf(
    recurringControllerConfirm<true>({ body: { ids } }),
  )
  await refreshAll()
  return answer
}

/** Looks for series again over every transaction. */
export async function detectItems() {
  const answer = await dataOf(recurringControllerDetect<true>())
  await refreshAll()
  return answer
}

/** « Abonnements » expenses whose series is not followed (#784). */
export const unfollowedQuery = queryOptions({
  queryKey: [...LIST, 'unfollowed'] as const,
  queryFn: () => dataOf(recurringControllerUnfollowed<true>()),
  staleTime: 0,
})

/**
 * An expense becomes a followed monthly item, or with `keep` false is
 * marked « Pas un abonnement ». Answers the item and its status before.
 */
export async function followExpense(transactionId: string, keep: boolean) {
  const answer = await dataOf(
    recurringControllerFollow<true>({
      body: { transactionId, cadence: keep ? 'monthly' : null },
    }),
  )
  void refreshAll()
  return answer
}

/** « C'est Musicly » (#938): charges join a followed item's series. */
export async function attachCharges(id: string, transactionIds: string[]) {
  const answer = await dataOf(
    recurringControllerAttachCharges<true>({
      path: { id },
      body: { transactionIds },
    }),
  )
  void refreshAll()
  return answer
}

/** Undo of `attachCharges`: the charges leave, its « Prévu » come back. */
export async function detachCharges(id: string, body: DetachChargesDto) {
  await dataOf(recurringControllerDetachCharges<true>({ path: { id }, body }))
  void refreshAll()
}

/** Removes an item: the undo of what made it. */
export async function removeItem(id: string) {
  await dataOf(recurringControllerRemove<true>({ path: { id } }))
  void refreshAll()
}

/** Adds a subscription by hand, before its first charge (#914). */
export async function createItem(body: CreateRecurringItemDto) {
  const saved = await dataOf(recurringControllerCreate<true>({ body }))
  void refreshAll()
  return saved
}

/** « Changer d'offre » (#914): a new price and cadence from a day. */
export async function changePlan(id: string, body: ChangePlanDto) {
  const saved = await dataOf(
    recurringControllerChangePlan<true>({ path: { id }, body }),
  )
  void refreshAll()
  return saved
}

/** Its share (#359), « Juste pour moi » or none of its own (#1879). */
export async function saveShare(id: string, save: RecurringShareSave) {
  const path = { id }
  if (save.by === 'share')
    await owedLinksControllerSetRecurringShare<true>({ path, body: save.body })
  else if (save.by === 'clear')
    await owedLinksControllerClearRecurringShare<true>({ path })
  else
    await recurringControllerUpdate<true>({
      path,
      body: { justForMe: save.justForMe },
    })
  void refreshAll()
}

/**
 * Files the proof of a cancellation (#948): in the vault, linked to the item,
 * dated by its end so that Documents shows it in « Résiliations » of that
 * year. False when the file was refused: the cancellation stands without it.
 */
export async function fileProof(
  item: Pick<RecurringItemDto, 'id' | 'name' | 'endedOn'>,
  proof: Receipt | null,
): Promise<boolean> {
  if (!proof) return true
  const { endedOn } = item
  try {
    await fileInVault(proof, {
      kind: 'cancellation',
      title: `Résiliation ${item.name}`.slice(0, 120),
      recurringItemId: item.id,
      ...(endedOn && { periodStart: endedOn, periodEnd: endedOn }),
    })
  } catch {
    return false
  }
  await refreshAll()
  return true
}
