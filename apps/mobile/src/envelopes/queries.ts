import { queryOptions } from '@tanstack/react-query'
import {
  envelopesControllerApplySplit,
  envelopesControllerAttach,
  envelopesControllerDetail,
  envelopesControllerDismiss,
  envelopesControllerForAccount,
  envelopesControllerLinkPayment,
  envelopesControllerMove,
  envelopesControllerOffers,
  envelopesControllerRemove,
  envelopesControllerSetEstimate,
  envelopesControllerSetSplitKey,
  envelopesControllerUnlinkPayment,
  envelopesControllerUpdate,
  transactionsControllerList,
} from '#/api'
import { estimateBody } from '@capi/shared/estimate'
import type { EstimateDraft } from '@capi/shared/estimate'
import type {
  EnvelopeDetailDto,
  MoveEnvelopeMoneyDto,
  UpdateEnvelopeDto,
} from '#/api/types.gen'
import { dataOf, queryClient, refreshAll } from '#/lib/queries'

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

/** The page shows the answer at once, the other screens read again. */
async function show(id: string, detail: EnvelopeDetailDto) {
  queryClient.setQueryData(envelopeQuery(id).queryKey, detail)
  await refreshAll()
}

/** Saves the whole estimate (#940): the target is then its lines and margin. */
export async function saveEstimate(id: string, draft: EstimateDraft) {
  const body = estimateBody(draft)
  await show(
    id,
    await dataOf(envelopesControllerSetEstimate<true>({ path: { id }, body })),
  )
}

/** Counts an expense as paid for a line of the estimate. */
export async function linkPayment(
  id: string,
  lineId: string,
  transactionId: string,
) {
  const body = { lineId, transactionId }
  await show(
    id,
    await dataOf(envelopesControllerLinkPayment<true>({ path: { id }, body })),
  )
}

export async function unlinkPayment(id: string, transactionId: string) {
  await show(
    id,
    await dataOf(
      envelopesControllerUnlinkPayment<true>({ path: { id, transactionId } }),
    ),
  )
}

const PICK_LIMIT = 15

/** The latest expenses, narrowed by a search: one is picked as paid for a line. */
export const paidPickQuery = (search: string) =>
  queryOptions({
    queryKey: ['transactions', 'line-payment-pick', search],
    queryFn: async () =>
      (
        await dataOf(
          transactionsControllerList<true>({
            query: {
              kind: 'expense',
              limit: PICK_LIMIT,
              ...(search ? { q: search } : {}),
            },
          }),
        )
      ).items,
  })

/** Each envelope's share of every saving on the account; the rest stays « libre ». */
export async function saveSplitKey(
  accountId: string,
  shares: { envelopeId: string; basisPoints: number }[],
) {
  await envelopesControllerSetSplitKey<true>({
    path: { id: accountId },
    body: { shares },
  })
  await refreshAll()
}

/** Takes each cut back to « libre », one after the other. */
export async function reduceEnvelopes(
  accountId: string,
  cuts: ReadonlyMap<string, number>,
) {
  try {
    for (const [fromEnvelopeId, amountCents] of cuts) {
      if (amountCents <= 0) continue
      await envelopesControllerMove<true>({
        body: { accountId, fromEnvelopeId, toEnvelopeId: null, amountCents },
      })
    }
  } finally {
    // Some may be done when one fails: the screens say what is.
    await refreshAll()
  }
}

/** « À ranger »: savings, transfers out and expenses that envelopes can take. */
export const offersQuery = queryOptions({
  queryKey: ['envelopes', 'offers'],
  queryFn: () => dataOf(envelopesControllerOffers<true>()),
})

/** A saving split among envelopes, as the owner chose. */
export async function applySplit(
  transactionId: string,
  shares: { envelopeId: string; amountCents: number }[],
) {
  await envelopesControllerApplySplit<true>({
    path: { transactionId },
    body: { shares },
  })
  await refreshAll()
}

/** Money out paid by one envelope, or carried with a transfer. */
export async function attachToEnvelope(
  share: { envelopeId: string; amountCents: number },
  transactionId: string,
) {
  await envelopesControllerAttach<true>({
    path: { id: share.envelopeId },
    body: { transactionId, amountCents: share.amountCents },
  })
  await refreshAll()
}

/** « Non, laisser »: the offer is not made again. */
export async function dismissOffer(transactionId: string) {
  await envelopesControllerDismiss<true>({ path: { transactionId } })
  await refreshAll()
}
