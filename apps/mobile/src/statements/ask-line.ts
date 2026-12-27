import { fileValuesOf, issueSentence } from '@capi/shared/import-lines'
import type { FileValues, LineValues } from '@capi/shared/import-lines'
import { router } from 'expo-router'
import { haptic } from '#/lib/haptics'

export interface LineAsked {
  importId: string
  lineNumber: number
  /** What the file gave, or what was typed before. */
  initial: LineValues | null
  /** Why the line was not read, in one sentence; none for a typed one. */
  sentence?: string
  /** What the file holds for each field, the blamed ones marked. */
  fileValues?: FileValues | null
  /** The file has a balance on its lines (or was not split into columns). */
  withBalance: boolean
  /** Already typed by hand: it can be left out again. */
  typed: boolean
}

let asked: LineAsked | null = null

/** Opens a line of a statement's preview to type it by hand, a half panel. */
function askLine(request: LineAsked) {
  asked = request
  haptic.open()
  router.push('/ligne-releve')
}

export const lineAsked = () => asked

interface Issue {
  lineNumber: number
  message: string
  cells: { field: string | null; value: string }[] | null
  draft: LineValues | null
}

/** A file whose lines have a balance, or a line not split into columns. */
const hasBalance = (issue: Pick<Issue, 'cells'>) =>
  !issue.cells || issue.cells.some((cell) => cell.field === 'balance')

/** An unreadable line, to type by hand. */
export const askIssue = (importId: string, issue: Issue) =>
  askLine({
    importId,
    lineNumber: issue.lineNumber,
    initial: issue.draft,
    sentence: issueSentence(issue)
      .map((part) => (typeof part === 'string' ? part : part.value))
      .join(''),
    fileValues: fileValuesOf(issue),
    withBalance: hasBalance(issue),
    typed: false,
  })

/** A line typed before, to change or to leave out again. */
export const askTyped = (
  importId: string,
  row: LineValues & {
    lineNumber: number
    fixedFrom: Pick<Issue, 'cells'> | null
  },
) =>
  askLine({
    importId,
    lineNumber: row.lineNumber,
    initial: {
      bookingDate: row.bookingDate,
      valueDate: row.valueDate,
      amountCents: row.amountCents,
      balanceAfterCents: row.balanceAfterCents,
      rawLabel: row.rawLabel,
    },
    withBalance:
      row.balanceAfterCents !== null ||
      (row.fixedFrom !== null && hasBalance(row.fixedFrom)),
    typed: true,
  })
