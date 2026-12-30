import {
  Button,
  ConfirmDialog,
  EmptyState,
  SearchField,
  Skeleton,
} from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { PlusIcon, SearchXIcon, WandSparklesIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from '#/lib/toast'
import type { CategorizationRuleDto } from '#/api/types.gen'
import { PageHeader } from '#/components/app-shell'
import { plural } from '@capi/shared/plural'
import { listRules, ruleOverlaps } from '@capi/shared/rules'
import { accountsQuery, categoriesQuery } from '#/lib/queries'
import { LoadError } from '#/components/errors'
import { SettingsGroup, SettingsLinkRow } from '#/components/settings'
import { ROUTES } from '#/lib/routes'
import { ruleErrorMessage } from './errors'
import {
  afterTransactionsChanged,
  applyRules,
  rulesInsightsQuery,
  rulesQuery,
} from './queries'
import { EvaluationOrder } from './EvaluationOrder'
import { RuleEditorSheet } from './RuleEditorSheet'
import { RuleRow } from './RuleRow'
import { useRuleActions } from './use-rule-actions'

type Editing = { rule: CategorizationRuleDto | null } | null

/**
 * Settings page of the categorization rules (#299, redrawn by #1782, the
 * owner's « Mot, flèche, bloc de couleur »): a search, then one row a rule,
 * its word pointing at its category's block of colour, with how often it
 * was used over 12 months; « Nouvelle règle »; at the foot « À départager »,
 * the rules that overlap on a page of their own, and « Avancé ». There is
 * no order to set: the most specific rule wins, and the explicit order (a
 * rule's priority) stays under « Avancé ». Every save applies the rules to
 * the existing transactions, with « Annuler ».
 */
export function RulesPage() {
  const queryClient = useQueryClient()
  const rules = useQuery({ ...rulesQuery, staleTime: 0 })
  const insights = useQuery({ ...rulesInsightsQuery, staleTime: 0 })
  const categories = useQuery(categoriesQuery)
  const accounts = useQuery(accountsQuery)
  const actions = useRuleActions()
  const [editing, setEditing] = useState<Editing>(null)
  const [deleting, setDeleting] = useState<CategorizationRuleDto | null>(null)
  const [confirmApply, setConfirmApply] = useState(false)
  const [search, setSearch] = useState('')

  const list = rules.data ?? []
  const allCategories = categories.data ?? []
  const allAccounts = accounts.data ?? []
  const counts = new Map(
    (insights.data?.rules ?? []).map((usage) => [
      usage.ruleId,
      usage.matchCount,
    ]),
  )

  const apply = useMutation({
    mutationFn: applyRules,
    onSuccess: async ({ updated }) => {
      setConfirmApply(false)
      toast.success(
        updated === 0
          ? 'Aucune opération n’a changé'
          : `${plural(updated, 'opération mise à jour', 'opérations mises à jour')}`,
      )
      await afterTransactionsChanged(queryClient)
    },
    onError: (error) => toast.error(ruleErrorMessage(error)),
  })

  const newRule = () => setEditing({ rule: null })
  const found = listRules(list, allCategories, search)
  const overlaps = ruleOverlaps(insights.data?.conflicts ?? [], list).length

  return (
    <div className="@container space-y-6">
      <PageHeader
        title="Règles"
        actions={[
          {
            label: 'Nouvelle règle',
            icon: <WandSparklesIcon />,
            primary: true,
            onSelect: newRule,
            disabled: !rules.isSuccess,
          },
        ]}
      />

      {rules.isPending && (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      )}
      {rules.isError && (
        <LoadError error={rules.error} onRetry={() => rules.refetch()} />
      )}

      {rules.isSuccess && list.length === 0 && (
        <EmptyState
          variant="page"
          icon={<WandSparklesIcon />}
          title="Pas encore de règle"
          actions={
            <Button iconStart={<PlusIcon />} onClick={newRule}>
              Nouvelle règle
            </Button>
          }
        />
      )}

      {rules.isSuccess && list.length > 0 && (
        <>
          <SearchField
            aria-label="Chercher une règle"
            placeholder="Chercher"
            value={search}
            onValueChange={setSearch}
            autoComplete="off"
            containerClassName="[--control-fill:var(--card)] [--field-shadow:var(--glass-shadow-sm)]"
          />

          {found.length === 0 ? (
            <EmptyState icon={<SearchXIcon />} title="Aucune règle trouvée" />
          ) : (
            <ul aria-label="Règles" className="min-w-0 space-y-2">
              {found.map(({ rule, category }) => (
                <RuleRow
                  key={rule.id}
                  rule={rule}
                  category={category}
                  accounts={allAccounts}
                  matchCount={
                    insights.data ? (counts.get(rule.id) ?? 0) : undefined
                  }
                  onEdit={(target) => setEditing({ rule: target })}
                />
              ))}
            </ul>
          )}

          {overlaps > 0 && (
            <SettingsGroup label="Règles en double">
              <SettingsLinkRow
                to={ROUTES.rulesOverlaps}
                glyph="scales"
                tone="orange"
                title="À départager"
                value={{ words: String(overlaps) }}
              />
            </SettingsGroup>
          )}

          <EvaluationOrder
            rules={list}
            categories={allCategories}
            applying={apply.isPending}
            onApply={() => setConfirmApply(true)}
            onEdit={(rule) => setEditing({ rule })}
            reordering={actions.reorder.isPending}
            onReorder={(ids) =>
              actions.reorder.mutate({
                ids,
                previous: list.map((rule) => rule.id),
              })
            }
          />
        </>
      )}

      <RuleEditorSheet
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null)
        }}
        rule={editing?.rule ?? null}
        rules={list}
        categories={allCategories}
        accounts={allAccounts}
        onSaved={(rule, previous) => actions.saved.mutate({ rule, previous })}
        onDelete={setDeleting}
      />

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title="Supprimer la règle ?"
        description="Les opérations qu’elle a classées repassent par les autres règles ; celles qu’aucune ne reconnaît retournent dans À revoir. Vous pourrez annuler juste après."
        confirmLabel="Supprimer"
        variant="danger"
        loading={actions.remove.isPending}
        onConfirm={() => {
          if (!deleting) return
          actions.remove.mutate(deleting, {
            onSettled: () => setDeleting(null),
          })
        }}
      />

      <ConfirmDialog
        open={confirmApply}
        onOpenChange={setConfirmApply}
        title="Réappliquer toutes les règles ?"
        description="Les opérations non classées et celles classées par une règle sont recalculées. Celles que vous avez classées à la main ne changent pas."
        confirmLabel="Réappliquer"
        loading={apply.isPending}
        onConfirm={() => apply.mutate()}
      />
    </div>
  )
}
