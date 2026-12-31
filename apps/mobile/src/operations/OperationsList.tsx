import { ActivityIndicator, View } from 'react-native'
import { amountText } from '@capi/shared/amount-text'
import { formatHeadDay, formatListDay } from '@capi/shared/calendar'
import { formatCalendarDate } from '@capi/shared/money'
import type { DayGroup } from '@capi/shared/transaction-changes'
import type { AccountType, TransactionDto } from '#/api/types.gen'
import type { IsOn } from '#/lib/pages'
import { useHeadFigure } from '#/lib/head-figure'
import { useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Amount } from '#/ui/Amount'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'
import { flagsOf } from './flags'
import { OperationRow } from './OperationRow'

export interface RowActions {
  onOpen: (item: TransactionDto) => void
  onValidate: (item: TransactionDto) => void
  onFile: (item: TransactionDto) => void
  onReview: (item: TransactionDto) => void
}

/** The rows being ticked, in a list that can be (#1510). */
export interface RowsSelection {
  selecting: boolean
  selected: ReadonlySet<string>
  onSelectStart: (item: TransactionDto) => void
  onTick: (item: TransactionDto, on: boolean) => void
}

export interface RowsLook {
  reviewing: boolean
  /** The list spans several months: a day names its month. */
  manyMonths: boolean
  /** Rows show their own day: the list is sorted by amount. */
  dated: boolean
  accountTypes: ReadonlyMap<string, AccountType>
  isOn: IsOn
}

/** A day above its operations, with the day's net when it has several. */
export function DayHeading({
  group,
  manyMonths,
  followed = false,
}: {
  group: DayGroup
  manyMonths: boolean
  /** The page's header says the day being read and its net (#1838). */
  followed?: boolean
}) {
  const theme = useTheme()
  const passed = useHeadFigure(
    {
      name: formatHeadDay(group.date),
      value: group.hasTotal
        ? amountText(group.totalCents, {
            sign: group.totalCents > 0 ? 'always' : 'negative',
          })
        : undefined,
      leads: true,
    },
    followed,
  )
  return (
    <View
      ref={passed}
      collapsable={false}
      style={{
        flexDirection: 'row',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        gap: 12,
        paddingHorizontal: 10,
        paddingBottom: 8,
      }}
    >
      <T
        size={16}
        weight={600}
        color={theme.muted}
        accessibilityRole="header"
        numberOfLines={1}
        style={{ flexShrink: 1 }}
      >
        {formatListDay(group.date, manyMonths)}
      </T>
      {/* One row: its amount already says the day's net. */}
      {group.hasTotal && group.items.length > 1 && (
        <Amount
          cents={group.totalCents}
          size={16}
          tone={group.totalCents > 0 ? 'good' : 'muted'}
          sign={group.totalCents > 0 ? 'always' : 'negative'}
          accessibilityLabel={undefined}
        />
      )}
    </View>
  )
}

/** A day's operations in one white card, or a run of rows without a day. */
export function DayCard({
  group,
  look,
  actions,
  selection,
  followed,
}: {
  group: DayGroup<TransactionDto>
  look: RowsLook
  actions: RowActions
  /** Without it, a long press does nothing: an account's latest rows. */
  selection?: RowsSelection
  /** Opérations: the header follows the days. */
  followed?: boolean
}) {
  return (
    <View style={{ marginBottom: 22 }}>
      {!look.dated && (
        <DayHeading
          group={group}
          manyMonths={look.manyMonths}
          followed={followed}
        />
      )}
      <Card>
        {/* Rows are slid: the card's corners cut them, its shadow stays. */}
        <View
          style={{
            paddingVertical: 4,
            borderRadius: radii.card,
            overflow: 'hidden',
          }}
        >
          {group.items.map((item) => (
            <OperationRow
              key={item.id}
              item={item}
              flags={flagsOf(item, look.isOn)}
              accountType={
                item.accountId === null
                  ? undefined
                  : look.accountTypes.get(item.accountId)
              }
              day={
                look.dated ? formatCalendarDate(item.bookingDate) : undefined
              }
              reviewing={look.reviewing}
              {...actions}
              selecting={selection?.selecting}
              selected={selection?.selected.has(item.id)}
              onSelectStart={selection?.onSelectStart}
              onTick={selection?.onTick}
            />
          ))}
        </View>
      </Card>
    </View>
  )
}

/** While the list reads: the shape of a few days. */
export function ListSkeleton() {
  const theme = useTheme()
  return (
    <View accessibilityLabel="Chargement" style={{ gap: 22 }}>
      {[3, 2, 4].map((rows, at) => (
        <View
          key={at}
          style={{
            height: rows * 64 + 8,
            borderRadius: radii.card,
            backgroundColor: theme.skeleton,
          }}
        />
      ))}
    </View>
  )
}

/** The foot of the list while the next rows are read. */
export function ReadingMore({ reading }: { reading: boolean }) {
  const theme = useTheme()
  return (
    <View style={{ height: 44, justifyContent: 'center' }}>
      {reading && <ActivityIndicator color={theme.primary} />}
    </View>
  )
}
