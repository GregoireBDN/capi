import { formatWholeEuros } from '@capi/shared/money'
import {
  byCategory,
  byMonthlyShare,
  sectionMonthlyCents,
} from '@capi/shared/recurring-page'
import type { RecurringItemDto } from '#/api/types.gen'
import { ListCard } from './SectionCards'
import type { PageSection } from './SectionCards'
import { RecurringRow } from './RecurringRow'

interface RecurringListProps {
  section: PageSection
  items: RecurringItemDto[]
  today: string
  onEdit: (item: RecurringItemDto) => void
}

/** A section's heading id, the anchor the names under the total link to. */
export function sectionHeadingId(title: string) {
  return `recurring-${title.replace(/\W+/g, '-').toLowerCase()}`
}

/**
 * One group of confirmed items (#545, #1878): its name and what it costs a
 * month on the page, then its rows in one card, by category when there are
 * several, the biggest first. Tapping a row opens the editor.
 */
export function RecurringList({
  section,
  items,
  today,
  onEdit,
}: RecurringListProps) {
  if (items.length === 0) return null
  const credit = items[0].direction === 'credit'
  const headingId = sectionHeadingId(section.title)
  // The incomes stay one list: their category says what the title does.
  const groups = credit ? [] : byCategory(items)
  const rowsOf = (rows: readonly RecurringItemDto[]) => (
    <ul>
      {rows.map((item) => (
        <li key={item.id}>
          <RecurringRow
            item={item}
            today={today}
            color={section.color}
            onEdit={onEdit}
          />
        </li>
      ))}
    </ul>
  )
  return (
    <ListCard
      id={headingId}
      title={section.title}
      total={
        <>
          {items.every((item) => item.amountType === 'variable') ? '~ ' : ''}
          {credit ? '+' : ''}
          {formatWholeEuros(sectionMonthlyCents(items))}
          <span className="sr-only"> par mois</span>
        </>
      }
    >
      {groups.length > 1
        ? groups.map((group) => {
            const id = `${headingId}-${group.key}`
            return (
              <section key={group.key} aria-labelledby={id} className="pb-1">
                <div className="text-muted-foreground flex items-baseline justify-between gap-3 px-2.5 pt-2 text-xs font-semibold">
                  <h3 id={id} className="min-w-0 break-words">
                    {group.title}
                  </h3>
                  {group.monthlyCents !== null && (
                    <span className="shrink-0 tabular-nums">
                      {formatWholeEuros(group.monthlyCents)}
                      <span className="sr-only"> par mois</span>
                    </span>
                  )}
                </div>
                {rowsOf(group.items)}
              </section>
            )
          })
        : rowsOf(byMonthlyShare(items))}
    </ListCard>
  )
}
