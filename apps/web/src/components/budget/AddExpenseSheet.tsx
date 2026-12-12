import { useState } from 'react'
import { ManualTransactionSheet } from '#/components/expenses'

/**
 * A budget line's « + » (the owner, 2026-12-12, when Mouvements' « Résumé »
 * left): an expense added where it is followed, already in the line's
 * category, through the same sheet as Opérations' and the tab bar's « + ».
 * Returns the opener and the sheet to render.
 */
export function useAddExpenseSheet() {
  const [categoryId, setCategoryId] = useState<string | null>(null)
  const sheet = (
    <ManualTransactionSheet
      // A fresh draft for each line.
      key={categoryId ?? 'none'}
      open={categoryId !== null}
      onOpenChange={(open) => {
        if (!open) setCategoryId(null)
      }}
      initialKind="expense"
      initialCategoryId={categoryId ?? undefined}
    />
  )
  return { open: setCategoryId, sheet }
}
