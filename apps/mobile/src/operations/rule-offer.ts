import { queryOptions } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'
import {
  categorizationRulesControllerApply,
  categorizationRulesControllerCreate,
  categorizationRulesControllerRemove,
  categorizationRulesControllerSuggest,
} from '#/api'
import type {
  CategoryDto,
  CreateCategorizationRuleDto,
  TransactionDto,
} from '#/api/types.gen'
import { dataOf, refreshAll } from '#/lib/queries'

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

type Draft = Required<
  Pick<CreateCategorizationRuleDto, 'matchType' | 'labelPattern' | 'categoryId'>
>

/**
 * The rule the API proposes for a correction. The merchant, else the whole
 * label, when it can't say, or for an expense paid by a contact, on no
 * account.
 */
async function suggest({ transaction, category }: RuleOffer): Promise<Draft> {
  const { rawLabel, merchant, amountCents, accountId } = transaction
  const fallback: Draft = {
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
    queryKey: ['rules', 'suggestion', asked.transaction.id, asked.category.id],
    queryFn: () => suggest(asked),
    // Never replaced under the owner's typing.
    staleTime: Infinity,
  })

/** Applies the rules to what is there, never to what was filed by hand. */
async function apply(): Promise<number> {
  const { updated } = await dataOf(categorizationRulesControllerApply<true>())
  void refreshAll()
  return updated
}

/** Creates the rule and applies it at once: how many operations it moved. */
export async function addRule(body: Draft) {
  const rule = await dataOf(categorizationRulesControllerCreate<true>({ body }))
  return { rule, updated: await apply() }
}

/** « Annuler » of a new rule: it goes, and the others are applied again. */
export async function removeRule(id: string) {
  await categorizationRulesControllerRemove<true>({ path: { id } })
  return apply()
}
