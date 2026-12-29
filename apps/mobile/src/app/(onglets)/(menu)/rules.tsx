import { SETTING_ICONS } from '#/settings/setting-pages'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { WandSparkles } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { groupRules } from '@capi/shared/rules'
import type {
  AccountDto,
  CategorizationRuleDto,
  CategoryDto,
} from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { accountsQuery, categoriesQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { applyAll, prefer, reorder } from '#/rules/actions'
import { Conflicts } from '#/rules/Conflicts'
import { Order } from '#/rules/Order'
import {
  insightsQuery,
  ruleFailure,
  rulesQuery,
  showOrder,
} from '#/rules/queries'
import { RuleRows } from '#/rules/RuleRows'
import { Button } from '#/ui/Button'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { toastFailed } from '#/ui/Toast'

/** The rule's half panel; without one, a new rule. */
function open(rule?: CategorizationRuleDto) {
  haptic.open()
  router.push({ pathname: '/regle', params: rule ? { id: rule.id } : {} })
}

/**
 * Règles (Réglages, #299): the rules by category with how many operations
 * each catches over 12 months, those that overlap with a one-tap fix, the
 * order they are tried in, and « Nouvelle règle ». Every change is applied
 * to the operations there at once, with « Annuler ».
 */
export default function RulesPage() {
  const theme = useTheme()
  const rules = useQuery(rulesQuery)
  const categories = useQuery(categoriesQuery)
  const accounts = useQuery(accountsQuery)
  const [dragging, setDragging] = useState(false)
  const header = (
    <PageHeader
      title="Règles"
      icon={SETTING_ICONS.rules}
      back={{ label: 'Réglages', href: '/settings' }}
    />
  )
  if (rules.isError && !rules.data)
    return (
      <LoadError
        error={rules.error}
        busy={rules.isFetching}
        onRetry={() => void rules.refetch()}
      />
    )
  if (!rules.data)
    return (
      <Screen>
        {header}
        <View
          accessibilityLabel="Chargement"
          style={{
            height: 320,
            borderRadius: 30,
            backgroundColor: theme.skeleton,
          }}
        />
      </Screen>
    )
  const add = (
    <Button icon={WandSparkles} label="Nouvelle règle" onPress={() => open()} />
  )
  if (rules.data.length === 0)
    return (
      <Screen>
        {header}
        <EmptyState icon={WandSparkles} title="Pas encore de règle">
          {add}
        </EmptyState>
      </Screen>
    )
  return (
    <Screen still={dragging}>
      {header}
      {add}
      <Found
        rules={rules.data}
        categories={categories.data ?? []}
        accounts={accounts.data ?? []}
        onDragging={setDragging}
      />
    </Screen>
  )
}

function Found({
  rules,
  categories,
  accounts,
  onDragging,
}: {
  rules: readonly CategorizationRuleDto[]
  categories: readonly CategoryDto[]
  accounts: readonly AccountDto[]
  onDragging: (dragging: boolean) => void
}) {
  const insights = useQuery(insightsQuery)
  /** The rule being preferred, `order` or `apply`, while it is saved. */
  const [pending, setPending] = useState<string | null>(null)
  const counts =
    insights.data &&
    new Map(insights.data.rules.map((use) => [use.ruleId, use.matchCount]))

  async function run(what: string, change: () => Promise<void>) {
    if (pending) return
    setPending(what)
    try {
      await change()
      haptic.done()
    } catch (failure) {
      haptic.refused()
      toastFailed(ruleFailure(failure))
    } finally {
      setPending(null)
    }
  }

  return (
    <>
      <Conflicts
        conflicts={insights.data?.conflicts ?? []}
        rules={rules}
        categories={categories}
        pendingId={pending}
        onPrefer={(rule, over) => void run(rule.id, () => prefer(rule, over))}
      />
      {groupRules(rules, categories).map((group) => (
        <RuleRows
          key={group.categoryId}
          group={group}
          accounts={accounts}
          counts={counts}
          onOpen={open}
        />
      ))}
      <Order
        rules={rules}
        categories={categories}
        busy={pending === 'order' || pending === 'apply'}
        onDragging={onDragging}
        onApply={() => void run('apply', applyAll)}
        onReorder={(ids) => {
          const previous = rules.map((rule) => rule.id)
          // Shown at once, then saved and applied.
          showOrder(ids)
          void run('order', () => reorder(ids, previous))
        }}
      />
    </>
  )
}
