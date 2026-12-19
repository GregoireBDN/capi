import { cn } from '@capi/ui'
import { ChevronRightIcon } from 'lucide-react'
import type { RecurringItemDto } from '#/api/types.gen'
import { formatCents } from '#/lib/money'
import { ROW_BUTTON } from '#/lib/row-list'
import { BandCard, BandTotal } from './BandCard'
import { KindGroup, kindGroups } from './KindGroup'
import type { BandSection } from './BandCard'
import { RecurringAvatar } from './RecurringAvatar'
import { RowBody } from './RecurringRow'

interface RecurringListProps {
  section: BandSection
  items: RecurringItemDto[]
  /** The page's biggest monthly cost, so every section's bars compare. */
  maxMonthlyCents?: number
  today: string
  onEdit: (item: RecurringItemDto) => void
  /** Subscriptions (#1226): rows under a small heading per kind. */
  byKind?: boolean
}

/** A section's items in the order shown: the biggest monthly cost first. */
function byMonthlyShare(items: readonly RecurringItemDto[]) {
  return [...items].sort(
    (a, b) =>
      monthlyShare(b) - monthlyShare(a) || a.name.localeCompare(b.name, 'fr'),
  )
}

/** A section card's heading id, the anchor the total's blocks link to. */
export function sectionHeadingId(title: string) {
  return `recurring-${title.replace(/\W+/g, '-').toLowerCase()}`
}

/** What a row's bar measures: the owner's part of a month (#359). */
export function monthlyShare(item: RecurringItemDto) {
  return Math.round(item.ownYearlyCostCents / 12)
}

/**
 * One group of confirmed items (#545), in its section's card (« A · Une
 * carte par section », #1218): the band says what the group costs a
 * month, then the biggest first. Each row: the item's monogram in the
 * section's colour (a ring for a prepaid plan), its name and amount per
 * period, a bar of its monthly cost against the page's biggest
 * (`maxMonthlyCents`), and under it the next date and what changed.
 * Tapping a row opens the editor. Subscriptions (`byKind`, #1226) sit
 * under a small heading per kind, the biggest kind first; one kind alone
 * shows no heading.
 */
export function RecurringList({
  section,
  items,
  today,
  onEdit,
  maxMonthlyCents,
  byKind = false,
}: RecurringListProps) {
  if (items.length === 0) return null
  const headingId = sectionHeadingId(section.title)
  const credit = items[0].direction === 'credit'
  const activeYearly = items
    .filter((item) => item.active && !item.ended)
    // The owner's part of an item shared with a contact (#359).
    .reduce((sum, item) => sum + item.ownYearlyCostCents, 0)
  const sorted = byMonthlyShare(items)
  const max = Math.max(maxMonthlyCents ?? 0, ...sorted.map(monthlyShare), 1)
  const groups = byKind ? kindGroups(sorted) : []
  const rowsOf = (list: readonly RecurringItemDto[]) => (
    <ul className="space-y-0.5">
      {list.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            onClick={() => onEdit(item)}
            aria-label={`Modifier ${item.name}`}
            data-active={item.active}
            className={cn(
              ROW_BUTTON,
              'flex min-w-0 items-center gap-3 px-2.5 py-2 data-[active=false]:opacity-55',
            )}
          >
            <RecurringAvatar item={item} today={today} color={section.color} />
            <RowBody
              item={item}
              today={today}
              credit={credit}
              max={max}
              color={section.color}
            />
            <ChevronRightIcon
              aria-hidden="true"
              className="text-muted-foreground -ms-1 size-4 shrink-0"
            />
          </button>
        </li>
      ))}
    </ul>
  )
  return (
    <BandCard
      id={headingId}
      section={section}
      end={
        <BandTotal>
          {items.every((item) => item.amountType === 'variable') ? '~ ' : ''}
          {credit ? '+' : ''}
          {formatCents(Math.round(activeYearly / 12))}
          <span className="sr-only"> par mois</span>
        </BandTotal>
      }
    >
      {groups.length > 1
        ? groups.map((group) => (
            <KindGroup key={group.kind} kind={group.kind} cents={group.cents}>
              {rowsOf(group.items)}
            </KindGroup>
          ))
        : rowsOf(sorted)}
    </BandCard>
  )
}
