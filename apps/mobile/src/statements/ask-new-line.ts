import { effectiveCategoryId } from '@capi/shared/import-preview'
import type { PreviewChoices } from '@capi/shared/import-preview'
import { NOTHING_SAID, otherEntries } from '@capi/shared/statement-line'
import type { LineEdit, StatementEntry } from '@capi/shared/statement-line'
import { router } from 'expo-router'
import type {
  CategoryDto,
  ImportDetailDto,
  ImportPreviewRowDto,
} from '#/api/types.gen'
import { haptic } from '#/lib/haptics'

/** What the panel says of a line: its category and the rest. */
export interface LineSaid {
  edit: LineEdit
  categoryId: string | null
}

export interface NewLineAsked extends LineSaid {
  row: ImportPreviewRowDto
  /** The account the statement is of. */
  accountId: string
  /** The statement's other new lines, with what is said of them. */
  others: StatementEntry<CategoryDto>[]
  /** « C'est bon »: kept with the statement, nothing is saved. */
  onSaid: (said: LineSaid) => void
}

let asked: NewLineAsked | null = null

/** Opens the half panel of a statement's new line (#1833). */
export function askNewLine({
  detail,
  row,
  categories,
  choices,
  onSaid,
}: {
  detail: ImportDetailDto
  row: ImportPreviewRowDto
  categories: readonly CategoryDto[]
  choices: PreviewChoices
  onSaid: NewLineAsked['onSaid']
}) {
  const edits = choices.edits ?? {}
  asked = {
    row,
    accountId: detail.accountId,
    edit: edits[row.lineNumber] ?? NOTHING_SAID,
    categoryId: effectiveCategoryId(row, choices),
    others: otherEntries(detail.preview?.rows ?? [], row, {
      edits,
      categoryOf: (other) =>
        categories.find(
          ({ id }) => id === effectiveCategoryId(other, choices),
        ) ?? null,
    }),
    onSaid,
  }
  haptic.open()
  router.push('/nouvelle-ligne')
}

export const newLineAsked = () => asked
