import { SETTING_ICONS } from '#/settings/setting-pages'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Scale, SearchX, WandSparkles } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { listRules, ruleOverlaps } from '@capi/shared/rules'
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
import { applyAll, reorder } from '#/rules/actions'
import { Order } from '#/rules/Order'
import {
  insightsQuery,
  ruleFailure,
  rulesQuery,
  showOrder,
} from '#/rules/queries'
import { RuleRow } from '#/rules/RuleRows'
import { Search } from '#/rules/Search'
import { SettingsLink } from '#/settings/SettingsRows'
import { Button } from '#/ui/Button'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { toastFailed } from '#/ui/Toast'
import { radii } from '#/lib/tokens'

/** The rule's half panel; without one, a new rule. */
function open(rule?: CategorizationRuleDto) {
  haptic.open()
  router.push({ pathname: '/regle', params: rule ? { id: rule.id } : {} })
}

/**
 * Règles (Réglages, #299, redrawn by #1782): « Nouvelle règle », a search,
 * one row a rule (its word pointing at its category's block of colour, how
 * often it was used over 12 months), then « À départager », the rules that
 * overlap on a page of their own, and « Avancé », the order they are tried
 * in. Every change is applied to the operations there at once, with
 * « Annuler ».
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
      // Without a rule the page has its own key.
      main={
        rules.data?.length === 0
          ? undefined
          : { label: 'Nouvelle règle', onPress: () => open() }
      }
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
            borderRadius: radii.card,
            backgroundColor: theme.skeleton,
          }}
        />
      </Screen>
    )
  if (rules.data.length === 0)
    return (
      <Screen>
        {header}
        <EmptyState icon={WandSparkles} title="Pas encore de règle">
          <Button
            icon={WandSparkles}
            label="Nouvelle règle"
            onPress={() => open()}
          />
        </EmptyState>
      </Screen>
    )
  return (
    <Screen still={dragging}>
      {header}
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
  const theme = useTheme()
  const insights = useQuery(insightsQuery)
  const [search, setSearch] = useState('')
  /** `order` or `apply`, while it is saved. */
  const [pending, setPending] = useState<string | null>(null)
  const counts =
    insights.data &&
    new Map(insights.data.rules.map((use) => [use.ruleId, use.matchCount]))
  const found = listRules(rules, categories, search)
  const overlaps = ruleOverlaps(insights.data?.conflicts ?? [], rules).length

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
      <Search value={search} onChange={setSearch} />
      {found.length === 0 ? (
        <EmptyState icon={SearchX} title="Aucune règle trouvée" />
      ) : (
        <View style={{ gap: 8 }}>
          {found.map(({ rule, category }) => (
            <RuleRow
              key={rule.id}
              rule={rule}
              category={category}
              accounts={accounts}
              count={counts ? (counts.get(rule.id) ?? 0) : undefined}
              onOpen={() => open(rule)}
            />
          ))}
        </View>
      )}
      {overlaps > 0 && (
        <SettingsLink
          icon={Scale}
          color={theme.chart2}
          title="À départager"
          state={String(overlaps)}
          to="/rules/overlaps"
        />
      )}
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
