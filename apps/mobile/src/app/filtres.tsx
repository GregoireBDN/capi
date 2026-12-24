import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import {
  ArrowDownUp,
  ArrowUpDown,
  ChevronLeft,
  CircleHelp,
  Landmark,
  LayoutGrid,
  Tag,
  Zap,
} from 'lucide-react-native'
import { useState } from 'react'
import { ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { pickableCategories } from '@capi/shared/categories'
import {
  KIND_GROUP_LABELS,
  KIND_LABELS,
  TRANSACTION_KINDS,
} from '@capi/shared/transaction-labels'
import {
  chipFilterCount,
  compactSearch,
  SORT_LABELS,
  SORTS,
  UNCATEGORIZED,
} from '@capi/shared/transaction-search'
import type { TransactionsSearch } from '@capi/shared/transaction-search'
import { haptic } from '#/lib/haptics'
import { ACCOUNT_ICONS, categoryIcon } from '#/lib/icons'
import { accountsQuery, categoriesQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { setSearch, useSearch } from '#/operations/search'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import type { ChoiceLine } from '#/ui/Choices'
import { PanelPages } from '#/ui/PanelPages'
import { RoundKey } from '#/ui/RoundKey'
import { SwitchRow, ValueRow } from '#/ui/SettingRow'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'

type List = 'account' | 'category' | 'kind' | 'sort'
const TITLES: Record<List, string> = {
  account: 'Compte',
  category: 'Catégorie',
  kind: 'Type',
  sort: 'Tri',
}
/** The value of a list that filters nothing. */
const ALL = 'all'
/** The accounts that hold operations: a bank's, a card entered by hand. */
const WITH_OPERATIONS = ['checking', 'savings', 'meal_voucher', 'gift_card']

/**
 * The filters of Opérations (#406, #1262), a half panel: the account, the
 * category, the type, the one-offs, then the order. A list opens as a page
 * of the same panel; a choice applies at once and comes back.
 */
export default function Filters() {
  const theme = useTheme()
  const { bottom } = useSafeAreaInsets()
  const search = useSearch()
  const accounts = useQuery(accountsQuery).data ?? []
  const categories = useQuery(categoriesQuery).data ?? []
  const [list, setList] = useState<List>('account')
  const [step, setStep] = useState(0)

  const set = (next: Partial<TransactionsSearch>) =>
    setSearch(compactSearch({ ...search, ...next }))
  const open = (next: List) => {
    setList(next)
    setStep(1)
  }

  const shown = accounts.filter(
    ({ type, archivedAt, id }) =>
      WITH_OPERATIONS.includes(type) && (!archivedAt || id === search.account),
  )
  const options: Record<List, ChoiceLine<string>[]> = {
    account: [
      { value: ALL, label: 'Tous les comptes', icon: LayoutGrid },
      ...shown.map(({ id, name, type }) => ({
        value: id,
        label: name,
        icon: ACCOUNT_ICONS[type].icon,
        color: theme[ACCOUNT_ICONS[type].tone],
      })),
    ],
    category: [
      { value: ALL, label: 'Toutes les catégories', icon: LayoutGrid },
      {
        value: UNCATEGORIZED,
        label: 'Sans catégorie',
        icon: CircleHelp,
        color: theme.muted,
      },
      ...TRANSACTION_KINDS.flatMap((kind) =>
        pickableCategories(categories, search.category)
          .filter((category) => category.kind === kind)
          .map(({ id, name, icon, color }) => ({
            value: id,
            label: name,
            note: kind === 'expense' ? undefined : KIND_GROUP_LABELS[kind],
            icon: categoryIcon(icon),
            color: color ?? theme.muted,
          })),
      ),
    ],
    kind: [
      { value: ALL, label: 'Tous les types', icon: LayoutGrid },
      ...TRANSACTION_KINDS.map((kind) => ({
        value: kind,
        label: KIND_LABELS[kind],
      })),
    ],
    sort: SORTS.map((sort) => ({ value: sort, label: SORT_LABELS[sort] })),
  }
  const values: Record<List, string> = {
    account: search.account ?? ALL,
    category: search.category ?? ALL,
    kind: search.kind ?? ALL,
    sort: search.sort ?? 'date_desc',
  }
  const named = (own: List, none: string) =>
    values[own] === ALL
      ? none
      : (options[own].find(({ value }) => value === values[own])?.label ?? none)

  function pick(value: string) {
    const chosen = value === ALL ? undefined : value
    if (list === 'sort')
      set({ sort: value === 'date_desc' ? undefined : (value as never) })
    else set({ [list]: chosen })
    setStep(0)
  }

  const count = chipFilterCount(search)
  const room = { padding: 18, paddingTop: 30, paddingBottom: bottom + 24 }
  return (
    <Sheet>
      <PanelPages step={step} onStep={setStep} locked>
        <ScrollView contentContainerStyle={{ ...room, gap: 16 }}>
          <T size={22} weight={600} accessibilityRole="header">
            Filtres
          </T>
          <Card style={{ paddingVertical: 6, paddingHorizontal: 14 }}>
            <ValueRow
              icon={Landmark}
              color={theme.chart1}
              label="Compte"
              value={named('account', 'Tous')}
              onPress={() => open('account')}
            />
            <ValueRow
              icon={Tag}
              color={theme.chart2}
              label="Catégorie"
              value={named('category', 'Toutes')}
              onPress={() => open('category')}
            />
            <ValueRow
              icon={ArrowUpDown}
              color={theme.chart3}
              label="Type"
              value={named('kind', 'Tous')}
              onPress={() => open('kind')}
            />
            <SwitchRow
              icon={Zap}
              color={theme.chart4}
              label="Exceptionnelles"
              value={search.oneOff === true}
              onChange={(on) => set({ oneOff: on ? true : undefined })}
            />
          </Card>
          <Card style={{ paddingVertical: 6, paddingHorizontal: 14 }}>
            <ValueRow
              icon={ArrowDownUp}
              color={theme.chart7}
              label="Tri"
              value={named('sort', SORT_LABELS.date_desc)}
              onPress={() => open('sort')}
            />
          </Card>
          <View style={{ gap: 8 }}>
            <Button
              label="Voir les opérations"
              onPress={() => {
                haptic.key()
                router.back()
              }}
            />
            {count > 0 && (
              <Button
                kind="quiet"
                label="Effacer les filtres"
                onPress={() => {
                  haptic.key()
                  set({
                    account: undefined,
                    category: undefined,
                    kind: undefined,
                    oneOff: undefined,
                  })
                }}
              />
            )}
          </View>
        </ScrollView>
        <ScrollView contentContainerStyle={{ ...room, gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <RoundKey
              kind="card"
              label="Retour aux filtres"
              icon={ChevronLeft}
              onPress={() => {
                haptic.key()
                setStep(0)
              }}
            />
            <T size={22} weight={600} accessibilityRole="header">
              {TITLES[list]}
            </T>
          </View>
          <Card style={{ padding: 7 }}>
            <ChoiceRows
              options={options[list]}
              value={values[list]}
              onChange={pick}
            />
          </Card>
        </ScrollView>
      </PanelPages>
    </Sheet>
  )
}
