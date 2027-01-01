import { formatWholeEuros } from '@capi/shared/money'
import {
  byCategory,
  byMonthlyShare,
  sectionMonthlyCents,
} from '@capi/shared/recurring-page'
import type { RecurringItemDto } from '#/api/types.gen'
import { ListSection, RowsCard } from './SectionCards'
import type { PageSection } from './SectionCards'
import type { PayingAccount } from './PaidByMark'
import { RecurringRow } from './RecurringRow'

interface RecurringListProps {
  section: PageSection
  items: RecurringItemDto[]
  today: string
  /** The accounts to name on the rows, by id (`payingAccounts`). */
  paying?: ReadonlyMap<string, PayingAccount>
  onEdit: (item: RecurringItemDto) => void
}

/** A section's heading id, the anchor the names under the total link to. */
export function sectionHeadingId(title: string) {
  return `recurring-${title.replace(/\W+/g, '-').toLowerCase()}`
}

/**
 * One group of confirmed items (#545, #1878): its name and what it costs a
 * month on the page, then its rows, a card for each category when there
 * are several, the biggest first. Tapping a row opens the editor.
 */
export function RecurringList({
  section,
  items,
  today,
  paying,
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
            account={paying?.get(item.accountId)}
            onEdit={onEdit}
          />
        </li>
      ))}
    </ul>
  )
  return (
    <ListSection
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
      {groups.length > 1 ? (
        groups.map((group) => (
          <RowsCard
            key={group.key}
            category={{
              id: `${headingId}-${group.key}`,
              title: group.title,
              total:
                group.monthlyCents === null
                  ? null
                  : formatWholeEuros(group.monthlyCents),
            }}
          >
            {rowsOf(group.items)}
          </RowsCard>
        ))
      ) : (
        <RowsCard>{rowsOf(byMonthlyShare(items))}</RowsCard>
      )}
    </ListSection>
  )
}
