import { currentMonth, formatMonth } from '@capi/shared/calendar'
import { displayLabel } from '@capi/shared/transaction-labels'
import type { Narrowed } from '@capi/shared/receipt-operation'
import type { DayGroup } from '@capi/shared/transaction-changes'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { CircleHelp, Search } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { TransactionDto } from '#/api/types.gen'
import { PanelPage } from '#/budget/PanelPage'
import { operationAsked } from '#/filing/ask-operation'
import { FilterPills } from '#/filing/FilterPills'
import { useFindOperation } from '#/filing/find-operation'
import { shortDay } from '#/lib/days'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { yearOf } from '#/lib/months'
import { accountsQuery, categoriesQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import {
  accountChoices,
  ALL,
  categoryChoices,
} from '#/operations/filter-choices'
import { DayHeading } from '#/operations/OperationsList'
import { coverageQuery } from '#/operations/queries'
import { Amount } from '#/ui/Amount'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import { Disc } from '#/ui/Disc'
import { LoadError } from '#/ui/LoadError'
import { MonthPicker } from '#/ui/Months'
import { PanelPages } from '#/ui/PanelPages'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'

type Filter = 'month' | 'category' | 'account'
const TITLES: Record<Filter, string> = {
  month: 'Mois',
  category: 'Catégorie',
  account: 'Compte',
}

/**
 * The operation a receipt goes with (#1640), a half panel: the one of the
 * amount it prints first, then the expenses by day, searched by name or by
 * amount and narrowed to a month, a category or an account (the owner,
 * 2026-12-29: « faudrait pouvoir filtrer »).
 */
export default function ReceiptOperation() {
  const [asked] = useState(operationAsked)
  const [typed, setTyped] = useState('')
  const [narrowed, setNarrowed] = useState<Narrowed>({})
  const [filter, setFilter] = useState<Filter>('month')
  const [step, setStep] = useState(0)
  const names = useNames(narrowed)
  const { same, days, list } = useFindOperation(
    { typed, narrowed },
    asked?.receipt,
  )
  const pick = (item: TransactionDto) => {
    haptic.choice()
    asked?.onPick(item)
    router.back()
  }
  const narrow = (value: string | undefined) => {
    setNarrowed({ ...narrowed, [filter]: value })
    setStep(0)
  }
  return (
    <Sheet>
      <PanelPages step={step} onStep={setStep} locked>
        <PanelPage title="Quelle opération ?">
          <TextField
            icon={Search}
            label="Nom ou montant"
            value={typed}
            onChange={setTyped}
            autoCapitalize="none"
            clearButtonMode="while-editing"
            maxLength={200}
          />
          <FilterPills
            pills={(Object.keys(TITLES) as Filter[]).map((name) => ({
              name,
              label: TITLES[name],
              value: names[name],
            }))}
            onOpen={(name) => {
              setFilter(name)
              setStep(1)
            }}
          />
          {list.isError && (
            <LoadError
              error={list.error}
              busy={list.isFetching}
              onRetry={() => void list.refetch()}
            />
          )}
          {same.length > 0 && (
            <View style={{ gap: 10 }}>
              <SectionTitle>Même montant</SectionTitle>
              <Operations items={same} dated onPick={pick} />
            </View>
          )}
          <Days days={days} found={list.isSuccess} onPick={pick} />
          {list.hasNextPage && (
            <Button
              kind="quiet"
              label="Voir plus"
              busy={list.isFetchingNextPage}
              onPress={() => {
                haptic.key()
                void list.fetchNextPage()
              }}
            />
          )}
        </PanelPage>
        <FilterPage
          filter={filter}
          value={narrowed[filter]}
          onBack={() => setStep(0)}
          onPick={narrow}
        />
      </PanelPages>
    </Sheet>
  )
}

/** The names of what narrows the list, for its pills. */
function useNames(narrowed: Narrowed): Partial<Record<Filter, string>> {
  const accounts = useQuery(accountsQuery).data ?? []
  const categories = useQuery(categoriesQuery).data ?? []
  const { month, category, account } = narrowed
  return {
    // This year's goes without saying.
    month:
      month && formatMonth(month).replace(` ${currentMonth().slice(0, 4)}`, ''),
    category:
      category &&
      (categories.find(({ id }) => id === category)?.name ?? 'Sans catégorie'),
    account: account && accounts.find(({ id }) => id === account)?.name,
  }
}

function Days({
  days,
  found,
  onPick,
}: {
  days: DayGroup<TransactionDto>[]
  found: boolean
  onPick: (item: TransactionDto) => void
}) {
  const theme = useTheme()
  if (found && days.length === 0)
    return (
      <T
        size={16.5}
        color={theme.muted}
        style={{ textAlign: 'center', paddingVertical: 30 }}
      >
        Rien trouvé
      </T>
    )
  return days.map((group) => (
    <View key={group.date}>
      <DayHeading group={{ ...group, hasTotal: false }} manyMonths />
      <Operations items={group.items} onPick={onPick} />
    </View>
  ))
}

function Operations({
  items,
  dated = false,
  onPick,
}: {
  items: readonly TransactionDto[]
  /** Out of the days' order: each says its own. */
  dated?: boolean
  onPick: (item: TransactionDto) => void
}) {
  const theme = useTheme()
  return (
    <Card style={{ paddingVertical: 4 }}>
      {items.map((item) => {
        const { category } = item
        return (
          <Row
            key={item.id}
            leading={
              <Disc
                icon={category ? categoryIcon(category.icon) : CircleHelp}
                color={category?.color ?? theme.muted}
                size={44}
              />
            }
            title={displayLabel(item)}
            subtitle={
              dated
                ? shortDay(item.bookingDate)
                : (category?.name ?? 'Sans catégorie')
            }
            amount={<Amount cents={item.amountCents} />}
            picks
            onPress={() => onPick(item)}
          />
        )
      })}
    </Card>
  )
}

/** One filter's choices, the panel's second page. */
function FilterPage({
  filter,
  value,
  onBack,
  onPick,
}: {
  filter: Filter
  value?: string
  onBack: () => void
  onPick: (value: string | undefined) => void
}) {
  const theme = useTheme()
  const accounts = useQuery(accountsQuery).data ?? []
  const categories = useQuery(categoriesQuery).data ?? []
  const months = useQuery(coverageQuery).data?.months ?? []
  const current = currentMonth()
  return (
    <PanelPage
      title={TITLES[filter]}
      back={{ label: 'Retour aux opérations', onPress: onBack }}
    >
      {filter === 'month' ? (
        <MonthPicker
          month={value ?? null}
          current={current}
          max={current}
          firstYear={yearOf(months.at(0) ?? current)}
          withData={new Set(months)}
          onPick={onPick}
          onAll={() => onPick(undefined)}
        />
      ) : (
        <Card style={{ padding: 7 }}>
          <ChoiceRows
            options={
              filter === 'account'
                ? accountChoices(accounts, theme, value)
                : categoryChoices(categories, theme, {
                    chosen: value,
                    kinds: ['expense'],
                  })
            }
            value={value ?? ALL}
            onChange={(own) => onPick(own === ALL ? undefined : own)}
          />
        </Card>
      )}
    </PanelPage>
  )
}
