import { router } from 'expo-router'
import { View } from 'react-native'
import { plural } from '@capi/shared/plural'
import { ALL_MONTHS, chipFilterCount } from '@capi/shared/transaction-search'
import type { TransactionsSearch } from '@capi/shared/transaction-search'
import type { TransactionDto } from '#/api/types.gen'
import { yearOf } from '#/lib/months'
import { useTheme } from '#/lib/theme'
import { Amount } from '#/ui/Amount'
import { askMonth } from '#/ui/ask-month'
import { MonthBar } from '#/ui/Months'
import { T } from '#/ui/T'
import { TextLink } from '#/ui/TextLink'
import { SearchBar } from './SearchBar'
import type { Operations } from './use-operations'
import { Pinned } from '#/nav/head-slot'

type Change = (next: Partial<TransactionsSearch>) => void

/** ‹ the month ›: its picker also offers « Toutes les dates ». */
export function OperationsMonth({
  page: { month, today, months },
  onMonth,
  onChange,
}: {
  page: Operations
  onMonth: (month: string) => void
  onChange: Change
}) {
  return (
    <Pinned>
      <MonthBar
        month={month}
        max={today}
        onChange={onMonth}
        onOpen={() =>
          askMonth({
            month,
            current: today,
            max: today,
            firstYear: yearOf(months.at(0) ?? today),
            withData: new Set(months),
            onPick: onMonth,
            onAll: () => onChange({ month: ALL_MONTHS }),
          })
        }
      />
    </Pinned>
  )
}

/** The search, « Filtres » inside it and « À revoir » at its end. */
export function OperationsSearch({
  search,
  page,
  onChange,
}: {
  search: TransactionsSearch
  page: Operations
  onChange: Change
}) {
  return (
    <SearchBar
      q={search.q ?? ''}
      // The order is chosen in the same panel.
      filters={chipFilterCount(search) + (search.sort ? 1 : 0)}
      reviewing={page.reviewing}
      reviewCount={page.reviewCount}
      onSearch={(q) => onChange({ q })}
      onFilters={() => router.push('/filtres')}
      // What waits is counted over every date, so is the queue it opens.
      onReview={(on) =>
        onChange(
          on ? { review: true, month: ALL_MONTHS } : { review: undefined },
        )
      }
    />
  )
}

/** The sum of what a search or a filter lists (#434). */
export function FilterSum({ cents }: { cents: number }) {
  const theme = useTheme()
  return (
    <View
      accessible
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingHorizontal: 10,
      }}
    >
      <T size={17} color={theme.muted}>
        Somme
      </T>
      <Amount
        cents={cents}
        size={17}
        sign={cents > 0 ? 'always' : 'negative'}
      />
    </View>
  )
}

/**
 * How many rows the list holds, and « Tout valider » in « À revoir » once
 * every row is read and has a category.
 */
export function ListCount({
  page: { total, reviewing, items, list },
  onValidateAll,
}: {
  page: Operations
  onValidateAll: (items: TransactionDto[]) => void
}) {
  const theme = useTheme()
  const toValidate = items.filter((item) => item.needsReview)
  const all =
    reviewing &&
    !list.hasNextPage &&
    toValidate.length > 0 &&
    toValidate.every((item) => item.categoryId !== null)
  return (
    <View
      style={{
        minHeight: 24,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 10,
        marginBottom: -8,
      }}
    >
      <T size={16} color={theme.muted} accessibilityLiveRegion="polite">
        {plural(total, 'opération')}
        {reviewing ? ' à revoir' : ''}
      </T>
      {all && (
        <TextLink
          label="Tout valider"
          onPress={() => onValidateAll(toValidate)}
        />
      )}
    </View>
  )
}
