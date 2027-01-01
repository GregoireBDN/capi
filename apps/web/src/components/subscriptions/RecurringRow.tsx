import { ItemRow } from '@capi/ui'
import {
  BanIcon,
  RefreshCwIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  TriangleAlertIcon,
  UsersIcon,
} from 'lucide-react'
import type { RecurringItemDto } from '#/api/types.gen'
import { shareText } from '@capi/shared/charge-part'
import { nextDate, rowAmount } from '@capi/shared/recurring-page'
import {
  formatChargedAfterEnd,
  formatEnd,
  formatPriceChange,
} from '@capi/shared/recurring'
import { PaidByMark } from './PaidByMark'
import type { PayingAccount } from './PaidByMark'

/** A row's short line (`nextDate`): an icon for an end or a renewal. */
function NextDate({ item, today }: { item: RecurringItemDto; today: string }) {
  const next = nextDate(item, today)
  if (!next) return null
  return (
    <>
      {next.kind === 'end' && <BanIcon aria-hidden="true" />}
      {next.kind === 'renewal' && <RefreshCwIcon aria-hidden="true" />}
      {next.kind === 'renewal' && (
        <span className="sr-only">Renouvellement </span>
      )}
      <span className="truncate">{next.text}</span>
    </>
  )
}

/**
 * What changed, as icons after a row's date (#545), each named for screen
 * readers; the editor says it in words. Only a charge after the end is in
 * colour (#1878): it asks for something.
 */
function RowSignals({
  item,
  today,
}: {
  item: RecurringItemDto
  today: string
}) {
  const priceChange = formatPriceChange(item, today)
  const end = formatEnd(item, today)
  const showsEnd =
    end !== null &&
    item.active &&
    item.nextExpectedDate !== null &&
    item.nextExpectedDate < item.endedOn!
  const charged = formatChargedAfterEnd(item, today)
  const shared = shareText(item)
  if (!priceChange && !showsEnd && !charged && !shared) return null
  const Trend =
    (item.priceChangeCents ?? 0) > 0 ? TrendingUpIcon : TrendingDownIcon
  return (
    <span className="ms-0.5 flex shrink-0 items-center gap-1.5">
      {priceChange && (
        <>
          <Trend aria-hidden="true" />
          <span className="sr-only">{priceChange}</span>
        </>
      )}
      {shared && (
        <>
          <UsersIcon aria-hidden="true" />
          <span className="sr-only">{shared}</span>
        </>
      )}
      {showsEnd && (
        <>
          <BanIcon aria-hidden="true" />
          <span className="sr-only">{end}</span>
        </>
      )}
      {charged && (
        <span className="text-warning-foreground dark:text-warning flex items-center">
          <TriangleAlertIcon aria-hidden="true" />
          <span className="sr-only">{charged}</span>
        </span>
      )}
    </span>
  )
}

/** A row's amount (`rowAmount`), its period after it when not a month's. */
export function RowAmount({
  item,
  credit,
}: {
  item: RecurringItemDto
  credit: boolean
}) {
  const { amount, unit } = rowAmount(item, credit)
  return (
    <>
      {amount}
      {unit && (
        <span className="text-muted-foreground text-xs font-normal">
          {' '}
          / {unit}
        </span>
      )}
    </>
  )
}

/**
 * A confirmed item (#545, #1878): its mark, its name on two lines at most,
 * its next date and what changed, its amount on the right. `account` is
 * given when several pay the page's items (#1972).
 */
export function RecurringRow({
  item,
  today,
  color,
  account,
  onEdit,
}: {
  item: RecurringItemDto
  today: string
  color: string
  account?: PayingAccount
  onEdit: (item: RecurringItemDto) => void
}) {
  const credit = item.direction === 'credit'
  return (
    <ItemRow
      onClick={() => onEdit(item)}
      aria-label={`Modifier ${item.name}${account ? `, payé par ${account.name}` : ''}`}
      data-active={item.active}
      className="px-2.5 data-[active=false]:opacity-55"
      leading={
        <PaidByMark
          name={item.name}
          icon={item.icon}
          color={color}
          account={account}
        />
      }
      title={item.name}
      wrapTitle
      subtitle={
        <>
          <NextDate item={item} today={today} />
          <RowSignals item={item} today={today} />
        </>
      }
      amount={<RowAmount item={item} credit={credit} />}
      chevron="none"
    />
  )
}
