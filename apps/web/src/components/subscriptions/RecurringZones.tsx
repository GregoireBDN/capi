import { useQuery } from '@tanstack/react-query'
import type { RecurringItemDto } from '#/api/types.gen'
import { Zone } from './BandCard'
import { EndedSection } from './EndedSection'
import type { RecurringGroups } from './format'
import { unfollowedQuery } from './queries'
import { RecurringList } from './RecurringList'
import { dueRenewals, RenewalReminders } from './RenewalReminders'
import { SECTIONS } from './sections'
import { SuggestionsSection } from './SuggestionsSection'
import { UnfollowedSection } from './UnfollowedSection'

/** Which list of `groupItems` each debit section shows. */
const GROUP_OF = {
  subscription: 'subscriptions',
  fixed: 'fixed',
  variable: 'variable',
} as const

/**
 * The page under its total (« A · Une carte par section », 2026-12-19):
 * every section a white card under a band of its colour, in four zones:
 * what asks for a decision, what goes out, what comes in, what is put
 * away. A zone with nothing in it is left out.
 */
export function RecurringZones({
  groups,
  items,
  today,
  maxMonthlyCents,
  onEdit,
  onEnd,
}: {
  groups: RecurringGroups
  items: readonly RecurringItemDto[]
  today: string
  maxMonthlyCents: number
  onEdit: (item: RecurringItemDto) => void
  onEnd: (item: RecurringItemDto) => void
}) {
  const unfollowedCount = useQuery(unfollowedQuery).data?.length ?? 0
  const todo =
    dueRenewals(items).length + groups.suggestions.length + unfollowedCount
  const debits =
    groups.subscriptions.length + groups.fixed.length + groups.variable.length
  const putAway = groups.ended.length + groups.dismissed.length
  return (
    <>
      {todo > 0 && (
        <Zone id="zone-todo" title="À traiter">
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
          <UnfollowedSection today={today} />
        </Zone>
      )}

      {debits > 0 && (
        <Zone id="zone-out" title="Ce qui part">
          {(['subscription', 'fixed', 'variable'] as const).map((key) => (
            <RecurringList
              key={key}
              section={SECTIONS[key]}
              items={groups[GROUP_OF[key]]}
              today={today}
              onEdit={onEdit}
              maxMonthlyCents={maxMonthlyCents}
            />
          ))}
        </Zone>
      )}

      {groups.incomes.length > 0 && (
        <Zone id="zone-in" title="Ce qui rentre">
          <RecurringList
            section={SECTIONS.incomes}
            items={groups.incomes}
            today={today}
            onEdit={onEdit}
          />
        </Zone>
      )}

      {putAway > 0 && (
        <Zone id="zone-away" title="Rangés">
          <EndedSection
            items={groups.ended}
            dismissed={groups.dismissed}
            today={today}
            onEdit={onEdit}
          />
        </Zone>
      )}
    </>
  )
}
