import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import {
  ArrowDownUp,
  ArrowUpDown,
  ChevronLeft,
  Landmark,
  LayoutGrid,
  Tag,
  Zap,
} from 'lucide-react-native'
import { useState } from 'react'
import { ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { KIND_LABELS, TRANSACTION_KINDS } from '@capi/shared/transaction-labels'
import {
  chipFilterCount,
  compactSearch,
  SORT_LABELS,
  SORTS,
} from '@capi/shared/transaction-search'
import type { TransactionsSearch } from '@capi/shared/transaction-search'
import { haptic } from '#/lib/haptics'
import { accountsQuery, categoriesQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import {
  accountChoices,
  ALL,
  categoryChoices,
} from '#/operations/filter-choices'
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

  const options: Record<List, ChoiceLine<string>[]> = {
    account: accountChoices(accounts, theme, search.account),
    category: categoryChoices(categories, theme, { chosen: search.category }),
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
