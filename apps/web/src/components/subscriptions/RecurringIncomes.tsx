import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { RecurringItemDto } from '#/api/types.gen'
import { categoriesQuery } from '#/lib/queries'
import { EndRecurringSheet } from './EndRecurringSheet'
import { currentDay } from '@capi/shared/calendar'
import { groupItems } from '@capi/shared/recurring'
import { recurringListQuery } from './queries'
import { currentItem } from '@capi/shared/recurring-draft'
import { RecurringEditor } from './RecurringEditor'
import { RecurringList } from './RecurringList'
import { SECTIONS } from './sections'

/**
 * The confirmed incomes that come back (salary, allowance, rent received),
 * shown on the Salaire page since 2026-12-19: Abonnements speaks of what
 * goes out only. The same band card and editor as the debit sections.
 * Hidden when there is none.
 */
export function RecurringIncomes() {
  const list = useQuery(recurringListQuery)
  const categories = useQuery(categoriesQuery)
  const [editing, setEditing] = useState<RecurringItemDto | null>(null)
  const [ending, setEnding] = useState<RecurringItemDto | null>(null)
  const today = currentDay()
  const incomes = list.data ? groupItems(list.data).incomes : []
  if (incomes.length === 0) return null
  return (
    <>
      <RecurringList
        section={SECTIONS.incomes}
        items={incomes}
        today={today}
        onEdit={setEditing}
      />
      <RecurringEditor
        item={currentItem(list.data, editing)}
        onOpenChange={(open) => {
          if (!open) setEditing(null)
        }}
        categories={categories.data ?? []}
        today={today}
        onEnd={(item) => {
          setEditing(null)
          setEnding(item)
        }}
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
}
