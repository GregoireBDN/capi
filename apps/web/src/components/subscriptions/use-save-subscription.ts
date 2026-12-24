import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { RecurringItemDto } from '#/api/types.gen'
import { parseEurosToCents } from '@capi/shared/amounts'
import { afterOwedChanged, setRecurringShare } from '#/components/owed'
import { formatDayMonth } from '@capi/shared/recurring'
import { shareOf } from '@capi/shared/new-subscription'
import type { PlanCadence } from '@capi/shared/new-subscription'
import type { NewSubscription } from './use-new-subscription'
import {
  addErrorMessage,
  afterPrepaidChanged,
  changeRecurringPlan,
  createRecurringItem,
  declarePrepaid,
  recurringErrorMessage,
  undoablePrepaidToast,
} from './queries'

/** The price, rhythm and first charge, the same added or changed (#914). */
function planBody(draft: NewSubscription) {
  const cadence: PlanCadence = draft.rhythm === 'weekly' ? 'weekly' : 'monthly'
  const creditCents = parseEurosToCents(draft.credit) ?? 0
  return {
    amountCents: parseEurosToCents(draft.amount) ?? 0,
    cadence,
    startsOn: draft.startsOn,
    creditCents: creditCents > 0 ? creditCents : null,
  }
}

/** Adds a subscription charged each period, then its share. */
async function addSubscription(
  draft: NewSubscription,
  chosen: { accountId: string; categoryId: string | null },
) {
  const created = await createRecurringItem({
    ...planBody(draft),
    ...chosen,
    name: draft.name.trim(),
  })
  const share = shareOf(draft)
  if (share) {
    try {
      await setRecurringShare(created.id, {
        contactId: draft.contactId,
        ...share,
        from: draft.startsOn,
      })
    } catch {
      // Added all the same: the share is set again from its editor.
      toast.error(`${created.name} ajouté, mais pas son partage.`)
    }
  }
  return created
}

function changePlan(draft: NewSubscription, item: RecurringItemDto) {
  const name = draft.name.trim()
  return changeRecurringPlan(item.id, {
    ...planBody(draft),
    ...(name !== item.name ? { name } : {}),
  })
}

/**
 * Saves « Nouvel abonnement » (#1263): added by hand, declared prepaid from
 * its payment, or `item`'s plan changed.
 */
export function useSaveSubscription(
  {
    draft,
    item,
    today,
    accountId,
    categoryId,
  }: {
    draft: NewSubscription
    item: RecurringItemDto | null
    today: string
    accountId: string
    categoryId: string | null
  },
  onDone: () => void,
) {
  const queryClient = useQueryClient()
  const plan = useMutation({
    mutationFn: () =>
      item
        ? changePlan(draft, item)
        : addSubscription(draft, { accountId, categoryId }),
    onSuccess: async (saved) => {
      onDone()
      await Promise.all([
        afterPrepaidChanged(queryClient),
        afterOwedChanged(queryClient),
      ])
      toast.success(
        item
          ? `${saved.name} : nouvelle offre le ${formatDayMonth(draft.startsOn, today)}`
          : `${saved.name} ajouté`,
      )
    },
    onError: (error) => toast.error(addErrorMessage(error, item !== null)),
  })
  const prepaid = useMutation({
    mutationFn: () =>
      declarePrepaid({
        transactionId: draft.payment!.id,
        termMonths: draft.termMonths,
        name: draft.name.trim(),
      }),
    onSuccess: (declaration) => {
      onDone()
      undoablePrepaidToast(queryClient, declaration)
    },
    onError: (error) => toast.error(recurringErrorMessage(error)),
  })
  return {
    save: () => (draft.rhythm === 'prepaid' ? prepaid.mutate() : plan.mutate()),
    pending: plan.isPending || prepaid.isPending,
  }
}
