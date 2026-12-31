import { formatWholeEuros } from '@capi/shared/money'
import {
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
 * month on the page, then the biggest first in one card. Tapping a row
 * opens the editor.
 */
export function RecurringList({
  section,
  items,
  today,
  onEdit,
}: RecurringListProps) {
  if (items.length === 0) return null
  const credit = items[0].direction === 'credit'
  return (
    <ListCard
      id={sectionHeadingId(section.title)}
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
      <ul>
        {byMonthlyShare(items).map((item) => (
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
    </ListCard>
  )
}
