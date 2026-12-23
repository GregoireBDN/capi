import type { OperationsRead, UnreadableReason } from './bank-connector'
import type { ParseIssue } from '#/common/files/parse-issue'

/** Said like a file's reader does, so the preview has its French words. */
const MESSAGES: Record<UnreadableReason, string> = {
  status: 'Unknown status',
  date: 'Invalid or missing date',
  amount: 'Invalid amount',
  label: 'Missing label',
}

/** What could not be read, as a file's unreadable lines, after its rows. */
export function unreadableIssues(
  unreadable: OperationsRead['unreadable'],
  rowCount: number,
): ParseIssue[] {
  const messages = Object.entries(unreadable).flatMap(([reason, count]) =>
    Array.from({ length: count }, () => MESSAGES[reason as UnreadableReason]),
  )
  return messages.map((message, index) => ({
    lineNumber: rowCount + index + 1,
    message,
  }))
}
