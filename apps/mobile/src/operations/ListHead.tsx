import { router } from 'expo-router'
import { ArrowDown, ArrowUp } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import { formatSignedWholeEuros, formatWholeEuros } from '@capi/shared/money'
import { plural } from '@capi/shared/plural'
import { ALL_MONTHS, chipFilterCount } from '@capi/shared/transaction-search'
import type { TransactionsSearch } from '@capi/shared/transaction-search'
import type { TransactionDto, TransactionSummaryDto } from '#/api/types.gen'
import { yearOf } from '#/lib/months'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { askMonth } from '#/ui/ask-month'
import { MonthBar } from '#/ui/Months'
import { SplitBar } from '#/ui/SplitBar'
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

/**
 * Over the list, as on the web: what came in and went out of what it lists
 * (transfers left out), one bar, then the count; and « Tout valider » in
 * « À revoir » once every row is read and has a category.
 */
export function ListSummary({
  search,
  page: { total, reviewing, items, list, sum },
  onValidateAll,
}: {
  search: TransactionsSearch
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
    <View style={{ gap: 10 }}>
      <Card style={{ paddingHorizontal: 18, paddingVertical: 14, gap: 10 }}>
        {!reviewing && search.kind !== 'transfer' && <InOut sum={sum} />}
        <T
          size={16}
          color={theme.muted}
          accessibilityLiveRegion="polite"
          style={{ textAlign: 'center' }}
        >
          {plural(total, 'opération')}
          {reviewing ? ' à revoir' : ''}
        </T>
      </Card>
      {all && (
        <View style={{ alignItems: 'flex-end', paddingHorizontal: 10 }}>
          <TextLink
            label="Tout valider"
            onPress={() => onValidateAll(toValidate)}
          />
        </View>
      )}
    </View>
  )
}

/** Money in and out, each with its figure, and the bar that compares them. */
function InOut({ sum }: { sum: TransactionSummaryDto | undefined }) {
  const theme = useTheme()
  const incoming = sum?.incomeCents ?? 0
  const outgoing = sum ? Math.abs(sum.expenseCents) : 0
  return (
    <>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <Figure
          icon={ArrowDown}
          label="Entrées"
          value={sum && formatSignedWholeEuros(incoming)}
          color={theme.primary}
        />
        <Figure
          icon={ArrowUp}
          label="Sorties"
          value={sum && formatWholeEuros(outgoing)}
          end
        />
      </View>
      <SplitBar
        parts={[
          { key: 'in', value: incoming, color: theme.primary },
          { key: 'out', value: outgoing, color: theme.primary, fill: 'pale' },
        ]}
      />
    </>
  )
}

function Figure({
  icon: Icon,
  label,
  value,
  color,
  end = false,
}: {
  icon: LucideIcon
  label: string
  /** Undefined while it is read: the card keeps its height. */
  value: string | undefined
  color?: string
  end?: boolean
}) {
  const theme = useTheme()
  return (
    <View
      accessible
      style={{ flexShrink: 1, alignItems: end ? 'flex-end' : 'flex-start' }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Icon size={15} color={theme.muted} />
        <T size={15} weight={500} color={theme.muted}>
          {label}
        </T>
      </View>
      <T
        size={36}
        weight="figure"
        tabular
        color={color}
        maxFontSizeMultiplier={1}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value ?? ' '}
      </T>
    </View>
  )
}
