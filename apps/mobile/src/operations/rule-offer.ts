import { queryOptions } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'
import type { RuleDraft } from '@capi/shared/rule-form'
import { categorizationRulesControllerSuggest } from '#/api'
import type { CategoryDto, TransactionDto } from '#/api/types.gen'
import { dataOf } from '#/lib/queries'

/** The correction a rule can be created from (#1264). */
export interface RuleOffer {
  transaction: TransactionDto
  category: CategoryDto
}

/**
 * The offer made after a category was corrected: read by the list, which
 * shows it, and by the rule's panel, which is another route.
 */
let offer: RuleOffer | null = null
const listeners = new Set<() => void>()

export function offerRule(next: RuleOffer | null) {
  offer = next
  listeners.forEach((listener) => listener())
}

export const useRuleOffer = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => offer,
    () => offer,
  )

/**
 * The rule the API proposes for a correction. The merchant, else the whole
 * label, when it can't say, or for an expense paid by a contact, on no
 * account.
 */
async function suggest({
  transaction,
  category,
}: RuleOffer): Promise<RuleDraft> {
  const { rawLabel, merchant, amountCents, accountId } = transaction
  const fallback: RuleDraft = {
    matchType: 'contains',
    labelPattern: merchant ?? rawLabel,
    categoryId: category.id,
  }
  if (accountId === null) return fallback
  try {
    const { matchType, labelPattern, categoryId } = await dataOf(
      categorizationRulesControllerSuggest<true>({
        body: {
          rawLabel,
          merchant,
          amountCents,
          accountId,
          categoryId: category.id,
        },
      }),
    )
    return { matchType, labelPattern, categoryId }
  } catch {
    return fallback
  }
}

export const suggestedRuleQuery = (asked: RuleOffer) =>
  queryOptions({
    queryKey: ['rule-suggestion', asked.transaction.id, asked.category.id],
    queryFn: () => suggest(asked),
    // Never replaced under the owner's typing.
    staleTime: Infinity,
  })
