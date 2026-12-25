import { queryOptions } from '@tanstack/react-query'
import type { RuleBody, RuleConditions } from '@capi/shared/rule-form'
import { ruleRefusal } from '@capi/shared/rules'
import {
  categorizationRulesControllerApply,
  categorizationRulesControllerCreate,
  categorizationRulesControllerInsights,
  categorizationRulesControllerList,
  categorizationRulesControllerMatches,
  categorizationRulesControllerPrefer,
  categorizationRulesControllerPreview,
  categorizationRulesControllerRemove,
  categorizationRulesControllerReorder,
  categorizationRulesControllerUpdate,
} from '#/api'
import type {
  CategorizationRuleDto,
  UpdateCategorizationRuleDto,
} from '#/api/types.gen'
import { dataOf, queryClient } from '#/lib/queries'
import { refusal } from '#/lib/refusal'
import { saveFailure } from '#/lib/session-fetch'

const KEY = ['rules'] as const

/** The rules in evaluation order (first match wins), with their `rank`. */
export const rulesQuery = queryOptions({
  queryKey: KEY,
  queryFn: () => dataOf(categorizationRulesControllerList<true>()),
  staleTime: 0,
})

/** How many operations each rule catches over 12 months, and the overlaps. */
export const insightsQuery = queryOptions({
  queryKey: [...KEY, 'insights'],
  queryFn: () => dataOf(categorizationRulesControllerInsights<true>()),
  staleTime: 0,
})

/** What some conditions catch over 12 months. */
export const matchesQuery = (body: RuleConditions) =>
  queryOptions({
    queryKey: [...KEY, 'matches', body],
    queryFn: () => dataOf(categorizationRulesControllerMatches<true>({ body })),
  })

/** What saving a rule and applying the rules would change. */
export const previewQuery = (body: RuleBody & { ruleId?: string }) =>
  queryOptions({
    queryKey: [...KEY, 'preview', body],
    queryFn: () => dataOf(categorizationRulesControllerPreview<true>({ body })),
    staleTime: 0,
  })

export const createRule = (body: RuleBody) =>
  dataOf(categorizationRulesControllerCreate<true>({ body }))

export const updateRule = (id: string, body: UpdateCategorizationRuleDto) =>
  dataOf(categorizationRulesControllerUpdate<true>({ path: { id }, body }))

export const deleteRule = (id: string) =>
  categorizationRulesControllerRemove<true>({ path: { id } })

/** Makes rule `id` win the operations it shares with `overRuleId`. */
export const preferRule = (id: string, overRuleId: string) =>
  categorizationRulesControllerPrefer<true>({
    path: { id },
    body: { overRuleId },
  })

/** The order set by hand: every rule id, the first evaluated first. */
export async function reorderRules(ids: string[]) {
  const ranked = await dataOf(
    categorizationRulesControllerReorder<true>({ body: { ids } }),
  )
  queryClient.setQueryData(KEY, ranked)
}

/** The list as it will be, shown before the API answers. */
export function showOrder(ids: readonly string[]) {
  queryClient.setQueryData<CategorizationRuleDto[]>(KEY, (before) => {
    if (!before) return before
    const byId = new Map(before.map((rule) => [rule.id, rule]))
    return ids.flatMap((id, rank) => {
      const rule = byId.get(id)
      return rule ? [{ ...rule, rank }] : []
    })
  })
}

/**
 * Applies the rules to what is there, never to what was filed by hand: how
 * many operations moved. Every page may show them: all is read again.
 */
export async function applyRules(): Promise<number> {
  const { updated } = await dataOf(categorizationRulesControllerApply<true>())
  void queryClient.invalidateQueries()
  return updated
}

export const rulesChanged = () =>
  void queryClient.invalidateQueries({ queryKey: KEY })

/** Why a rule was not saved: the API's refusal, else the panel's words. */
export const ruleFailure = (error: unknown): string =>
  ruleRefusal(refusal(error)) ?? saveFailure(error)
