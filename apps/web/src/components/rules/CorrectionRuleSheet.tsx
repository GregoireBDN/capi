import { queryOptions, useQuery } from '@tanstack/react-query'
import { categorizationRulesControllerSuggest } from '#/api'
import type { CorrectionRuleProps, RuleOffer } from '#/components/transactions'
import { accountsQuery, categoriesQuery } from '#/lib/queries'
import { rulesKey, rulesQuery } from './queries'
import type { RuleDraft } from '@capi/shared/rule-form'
import { RuleEditorSheet } from './RuleEditorSheet'
import { useRuleActions } from './use-rule-actions'

/**
 * The rule the API proposes for a correction. The merchant, else the whole
 * label, when it can't say, or for an expense paid by a contact (#359), on
 * no account.
 */
async function suggestDraft({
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
  const { data } = await categorizationRulesControllerSuggest({
    body: {
      rawLabel,
      merchant,
      amountCents,
      accountId,
      categoryId: category.id,
    },
    throwOnError: false,
  })
  if (!data) return fallback
  return {
    matchType: data.matchType,
    labelPattern: data.labelPattern,
    categoryId: data.categoryId,
  }
}

const suggestionQuery = (offer: RuleOffer) =>
  queryOptions({
    queryKey: [
      ...rulesKey,
      'suggestion',
      offer.transaction.id,
      offer.category.id,
    ] as const,
    queryFn: () => suggestDraft(offer),
    // Never replaced under the owner's typing.
    staleTime: Infinity,
  })

/**
 * « Créer une règle » after a correction (#1264): the rule panel of the
 * Règles page, filled in with the proposed word and the category just
 * chosen. Saved, the rule is applied at once, with « Annuler ».
 */
export function CorrectionRuleSheet({
  open,
  onOpenChange,
  offer,
  onDone,
}: CorrectionRuleProps) {
  // Asked as soon as the banner shows, so the panel opens filled in.
  const suggestion = useQuery(suggestionQuery(offer))
  const rules = useQuery({ ...rulesQuery, enabled: open })
  const categories = useQuery(categoriesQuery)
  const accounts = useQuery(accountsQuery)
  const { saved } = useRuleActions()

  return (
    <RuleEditorSheet
      open={open}
      onOpenChange={onOpenChange}
      rule={null}
      draft={suggestion.data}
      loading={suggestion.isPending}
      rules={rules.data ?? []}
      categories={categories.data ?? []}
      accounts={accounts.data ?? []}
      onSaved={(rule, previous) =>
        // Created even when applying it fails: the offer is over either way.
        saved.mutate({ rule, previous }, { onSettled: onDone })
      }
    />
  )
}
