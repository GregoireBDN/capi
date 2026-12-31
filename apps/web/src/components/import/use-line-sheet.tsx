import { effectiveCategoryId, withLineSaid } from '@capi/shared/import-preview'
import type { PreviewChoices } from '@capi/shared/import-preview'
import { NOTHING_SAID, otherEntries } from '@capi/shared/statement-line'
import { useRef, useState } from 'react'
import type { CategoryDto, ImportDetailDto, ImportPreviewRowDto } from '#/api'
import { LineSheet } from './LineSheet'
import type { AskedLine } from './LineSheet'

/** Opens a line's panel; `onSaid` runs once « C'est bon » is tapped. */
export type AskLine = (row: ImportPreviewRowDto, onSaid?: () => void) => void

/** The panel of a statement's line, and what opens it (#1833). */
export function useLineSheet({
  detail,
  categories,
  choices,
  setChoices,
}: {
  detail: ImportDetailDto
  categories: readonly CategoryDto[]
  choices: PreviewChoices
  setChoices: (change: (choices: PreviewChoices) => PreviewChoices) => void
}) {
  const [asked, setAsked] = useState<AskedLine | null>(null)
  const turn = useRef(0)
  const after = useRef<(() => void) | undefined>(undefined)

  const ask: AskLine = (row, onSaid) => {
    const edits = choices.edits ?? {}
    turn.current += 1
    after.current = onSaid
    setAsked({
      turn: turn.current,
      row,
      edit: edits[row.lineNumber] ?? NOTHING_SAID,
      categoryId: effectiveCategoryId(row, choices),
      others: otherEntries(detail.preview?.rows ?? [], row, {
        edits,
        categoryOf: (other) =>
          categories.find(
            ({ id }) => id === effectiveCategoryId(other, choices),
          ) ?? null,
      }),
    })
  }

  const sheet = (
    <LineSheet
      asked={asked}
      accountId={detail.accountId}
      accountName={detail.accountName}
      categories={categories}
      onClose={() => setAsked(null)}
      onSaid={(row, said) => {
        setChoices((prev) => withLineSaid(prev, row, said))
        setAsked(null)
        after.current?.()
      }}
    />
  )
  return { ask, sheet }
}
