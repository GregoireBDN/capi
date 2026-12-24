import { queryOptions } from '@tanstack/react-query'
import {
  envelopesControllerCreate,
  reservesControllerPlan,
  reservesControllerSetAllocation,
  reservesControllerSetCushion,
  reservesControllerSetOrder,
  savingsControllerSetTarget,
} from '#/api'
import type { CreateEnvelopeDto, ReservesDto } from '#/api/types.gen'
import { dataOf, queryClient, refreshAll } from '#/lib/queries'

/** Under the envelopes' key: every envelope change reads the plan again. */
const PLAN = ['envelopes', 'reserves'] as const

/** Réserves (#996): the savings plan, reserve by reserve. */
export const reservesQuery = queryOptions({
  queryKey: PLAN,
  queryFn: () => dataOf(reservesControllerPlan<true>()),
})

const show = (plan: ReservesDto) => queryClient.setQueryData(PLAN, plan)

/** The last order asked for: only its answer is shown. */
let asked = 0
let sending: Promise<unknown> = Promise.resolve()

/**
 * The order the plan fills the reserves in. `next` shows at once; moves made
 * meanwhile are sent one after the other, and only the last answer is kept.
 */
export function moveReserves(next: ReservesDto): Promise<void> {
  const mine = ++asked
  // A plan still on its way would put the old order back.
  void queryClient.cancelQueries({ queryKey: PLAN })
  show(next)
  const envelopeIds = next.reserves
    .filter((reserve) => reserve.targetCents !== null)
    .map((reserve) => reserve.envelopeId)
  const sent = sending
    .catch(() => undefined)
    .then(() =>
      dataOf(reservesControllerSetOrder<true>({ body: { envelopeIds } })),
    )
    .then(
      (plan) => {
        if (mine === asked) show(plan)
      },
      (failure: unknown) => {
        if (mine === asked)
          void queryClient.invalidateQueries({ queryKey: PLAN })
        throw failure
      },
    )
  sending = sent
  return sent
}

/** Which reserve is the cushion, filled first. */
export async function setCushion(envelopeId: string) {
  await reservesControllerSetCushion<true>({ body: { envelopeId } })
  await refreshAll()
}

/** A reserve's own part of each month; null gives the choice back to the plan. */
export async function setShare(
  envelopeId: string,
  monthlyCents: number | null,
) {
  show(
    await dataOf(
      reservesControllerSetAllocation<true>({
        body: { envelopeId, monthlyCents },
      }),
    ),
  )
}

/**
 * What is put aside each month, the savings target; null follows what was
 * moved to savings in the last complete month.
 */
export async function setMonthly(monthlyTargetCents: number | null) {
  await savingsControllerSetTarget<true>({ body: { monthlyTargetCents } })
  await refreshAll()
}

export async function createEnvelope(body: CreateEnvelopeDto) {
  const envelope = await dataOf(envelopesControllerCreate<true>({ body }))
  void refreshAll()
  return envelope
}
