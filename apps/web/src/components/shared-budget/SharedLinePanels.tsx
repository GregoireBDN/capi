import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { ReactNode } from 'react'
import type { SharedBudgetMonthDto, SharedLineDto } from '#/api/types.gen'
import { categoriesQuery } from '#/lib/queries'
import { SharedLineEditor } from './SharedLineForm'
import type { SharedLineTarget } from './SharedLineForm'
import { SharedLineSheet } from './SharedLineSheet'

/**
 * The panels of a shared budget's lines, for the Budget page's section and
 * the budget's own page (#1267): a line's panel, and the form that adds or
 * changes one, which takes that panel's place, never over it.
 */
export function useSharedLinePanels({
  budgetId,
  month,
  data,
}: {
  budgetId: string
  month: string
  data: SharedBudgetMonthDto | undefined
}): {
  openLine: (line: SharedLineDto) => void
  addLine: () => void
  panels: ReactNode
} {
  const categories = useQuery(categoriesQuery)
  const [lineId, setLineId] = useState<string | null>(null)
  const [target, setTarget] = useState<SharedLineTarget | null>(null)
  const line = data?.lines.find((l) => l.id === lineId) ?? null
  return {
    openLine: (opened) => setLineId(opened.id),
    addLine: () => setTarget({}),
    panels: (
      <>
        {data && (
          <SharedLineSheet
            data={data}
            line={line}
            categories={categories.data ?? []}
            onOpenChange={(next) => {
              if (!next) setLineId(null)
            }}
            onEdit={(edited) => {
              setLineId(null)
              setTarget({ line: edited })
            }}
          />
        )}
        <SharedLineEditor
          budgetId={budgetId}
          month={month}
          target={target}
          onClose={() => setTarget(null)}
        />
      </>
    ),
  }
}
