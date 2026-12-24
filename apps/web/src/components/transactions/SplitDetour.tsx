import type { CategoryDto, TransactionDto } from '#/api/types.gen'
import { SplitEditor } from './SplitEditor'
import type { EditDraft } from '@capi/shared/transaction-draft'

/**
 * « Répartir » in the editor's draft: changed as typed (#435), ‹ keeps it,
 * ✓ saves it with the rest.
 */
export function SplitDetour({
  item,
  categories,
  draft,
  initial,
  showErrors,
  onDraftChange,
}: {
  item: TransactionDto
  categories: readonly CategoryDto[]
  draft: EditDraft
  /** The draft as the editor opened: what « Réinitialiser » puts back. */
  initial: EditDraft
  /** ✓ was tried: say what is wrong. */
  showErrors: boolean
  onDraftChange: (draft: EditDraft) => void
}) {
  const changed =
    JSON.stringify(draft.splits) !== JSON.stringify(initial.splits)
  return (
    <SplitEditor
      item={item}
      parts={draft.splits}
      categories={categories}
      showError={showErrors}
      onChange={(splits) => onDraftChange({ ...draft, splits })}
      onReset={
        changed
          ? () => onDraftChange({ ...draft, splits: initial.splits })
          : undefined
      }
      onUnsplit={
        initial.splits.length > 0 && draft.splits.length > 0
          ? () => onDraftChange({ ...draft, splits: [] })
          : undefined
      }
    />
  )
}
