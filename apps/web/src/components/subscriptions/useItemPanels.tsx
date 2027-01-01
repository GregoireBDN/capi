import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { RecurringItemDto } from '#/api/types.gen'
import { categoriesQuery } from '#/lib/queries'
import { AddSubscriptionSheet } from './AddSubscriptionSheet'
import { EndRecurringSheet } from './EndRecurringSheet'
import { recurringListQuery } from './queries'
import { currentItem } from '@capi/shared/recurring-draft'
import { RecurringEditor } from './RecurringEditor'

/**
 * The panels a recurring item opens, for every page that lists some
 * (Abonnements, « L'année qui vient », a person's « Partage habituel »): its
 * editor, or straight its share, « Résilier » and the change of plan, each
 * reached from the editor.
 */
export function useItemPanels(today: string) {
  const categories = useQuery(categoriesQuery)
  const list = useQuery(recurringListQuery)
  const [editing, setEditing] = useState<RecurringItemDto | null>(null)
  /** The editor opened on its share only. */
  const [sharing, setSharing] = useState(false)
  const [ending, setEnding] = useState<RecurringItemDto | null>(null)
  const [changingPlan, setChangingPlan] = useState<RecurringItemDto | null>(
    null,
  )
  const panels = (
    <>
      <RecurringEditor
        item={currentItem(list.data, editing)}
        sharing={sharing}
        onOpenChange={(open) => {
          if (!open) setEditing(null)
        }}
        categories={categories.data ?? []}
        today={today}
        onEnd={(item) => {
          setEditing(null)
          setEnding(item)
        }}
        onChangePlan={(item) => {
          setEditing(null)
          setChangingPlan(item)
        }}
      />
      <AddSubscriptionSheet
        open={changingPlan !== null}
        onOpenChange={(open) => {
          if (!open) setChangingPlan(null)
        }}
        today={today}
        categories={categories.data ?? []}
        item={changingPlan}
      />
      <EndRecurringSheet
        item={ending}
        onOpenChange={(open) => {
          if (!open) setEnding(null)
        }}
        today={today}
      />
    </>
  )
  function open(item: RecurringItemDto, onShare: boolean) {
    setSharing(onShare)
    setEditing(item)
  }
  return {
    onEdit: (item: RecurringItemDto) => open(item, false),
    onShare: (item: RecurringItemDto) => open(item, true),
    onEnd: setEnding,
    panels,
  }
}
