import { queryOptions } from '@tanstack/react-query'
import {
  envelopesControllerDetail,
  envelopesControllerForAccount,
  envelopesControllerMove,
  envelopesControllerRemove,
  envelopesControllerUpdate,
} from '#/api'
import type { MoveEnvelopeMoneyDto, UpdateEnvelopeDto } from '#/api/types.gen'
import { dataOf, refreshAll } from '#/lib/queries'

/**
 * Envelopes (#430, ADR 0008): money set aside for a goal, split across
 * accounts. Nothing here changes a balance. Every key starts with
 * `envelopes`, which `refreshAll` reads again.
 */
export const envelopeQuery = (id: string) =>
  queryOptions({
    queryKey: ['envelopes', 'detail', id],
    queryFn: () => dataOf(envelopesControllerDetail<true>({ path: { id } })),
  })

/** An account's money envelope by envelope, and what is left « libre ». */
export const accountEnvelopesQuery = (accountId: string) =>
  queryOptions({
    queryKey: ['envelopes', 'account', accountId],
    queryFn: () =>
      dataOf(envelopesControllerForAccount<true>({ path: { id: accountId } })),
  })

/** Money into an envelope, out of it, or from one to another, on one account. */
export async function moveMoney(body: MoveEnvelopeMoneyDto) {
  await envelopesControllerMove<true>({ body })
  await refreshAll()
}

export async function updateEnvelope(id: string, body: UpdateEnvelopeDto) {
  await envelopesControllerUpdate<true>({ path: { id }, body })
  await refreshAll()
}

/** Its money goes back to « libre »; what it paid stays in its month. */
export async function removeEnvelope(id: string) {
  await envelopesControllerRemove<true>({ path: { id } })
  void refreshAll()
}
