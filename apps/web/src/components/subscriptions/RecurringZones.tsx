import { useQuery } from '@tanstack/react-query'
import type { RecurringItemDto } from '#/api/types.gen'
import { FoldCard } from './SectionCards'
import { ofAccount } from './AccountFilter'
import { EndedSection } from './EndedSection'
import type { RecurringGroups } from '@capi/shared/recurring'
import { accountsQuery } from '#/lib/queries'
import { unfollowedQuery } from './queries'
import { RecurringList } from './RecurringList'
import { dueRenewals, payingAccounts } from '@capi/shared/recurring-page'
import { RenewalReminders } from './RenewalReminders'
import { SECTIONS } from './sections'
import { SuggestionsSection } from './SuggestionsSection'
import { UnfollowedSection } from './UnfollowedSection'
import { YearAheadCard } from './YearAheadCard'

/** Which list of `groupItems` each debit section shows. */
const GROUP_OF = {
  subscription: 'subscriptions',
  fixed: 'fixed',
  variable: 'variable',
} as const

/**
 * The page under its total (#1878): what asks for a decision behind one row,
 * « À vérifier », then a list per section, « L'année qui vient » and what is
 * put away. Incomes live on the Salaire page (`RecurringIncomes`). A block
 * with nothing in it is left out.
 */
export function RecurringZones({
  groups,
  items,
  accountId,
  today,
  onEdit,
  onEnd,
}: {
  groups: RecurringGroups<RecurringItemDto>
  items: readonly RecurringItemDto[]
  /** Set when the page is filtered on an account (#1277). */
  accountId?: string
  today: string
  onEdit: (item: RecurringItemDto) => void
  onEnd: (item: RecurringItemDto) => void
}) {
  const unfollowedCount = ofAccount(
    useQuery(unfollowedQuery).data ?? [],
    accountId,
  ).length
  const debits = [...groups.subscriptions, ...groups.fixed, ...groups.variable]
  const paying = payingAccounts(debits, useQuery(accountsQuery).data ?? [])
  const todo =
    dueRenewals(items).length + groups.suggestions.length + unfollowedCount
  return (
    <>
      {todo > 0 && (
        <FoldCard
          id="todo-title"
          section={SECTIONS.todo}
          count={todo}
          label="à vérifier"
          waiting
        >
          <RenewalReminders
            items={items}
            today={today}
            onEdit={onEdit}
            onEnd={onEnd}
          />
          {groups.suggestions.length > 0 && (
            <SuggestionsSection
              suggestions={groups.suggestions}
              today={today}
              onEdit={onEdit}
            />
          )}
          <UnfollowedSection today={today} accountId={accountId} />
        </FoldCard>
      )}

      {(['subscription', 'fixed', 'variable'] as const).map((key) => (
        <RecurringList
          key={key}
          section={SECTIONS[key]}
          items={groups[GROUP_OF[key]]}
          today={today}
          paying={paying}
          onEdit={onEdit}
        />
      ))}

      {/* Its page counts every account: not under a filter. */}
      {!accountId && <YearAheadCard items={items} today={today} />}

      <EndedSection
        items={groups.ended}
        dismissed={groups.dismissed}
        today={today}
        onEdit={onEdit}
      />
    </>
  )
}
