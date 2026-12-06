import { transactionLinesView, transactionsTable } from './transactions.schema'

/**
 * The label a screen shows for a transaction: its merchant, else its bank
 * label. Both are under the user's key (#746), so the choice is made here,
 * after Drizzle decrypted them, never with `coalesce` in SQL.
 */
export const labelColumns = {
  shownMerchant: transactionsTable.merchant,
  shownRawLabel: transactionsTable.rawLabel,
}

/** The same from the `transaction_lines` view. */
export const lineLabelColumns = {
  shownMerchant: transactionLinesView.merchant,
  shownRawLabel: transactionLinesView.rawLabel,
}

type WithLabelColumns = {
  shownMerchant: string | null
  shownRawLabel: string | null
}

/**
 * `row` with `label` in place of the two columns of {@link labelColumns}
 * (null when a left join found no transaction).
 */
export function withShownLabel<T extends WithLabelColumns>(
  row: T,
): Omit<T, keyof WithLabelColumns> & { label: T['shownRawLabel'] } {
  const { shownMerchant, shownRawLabel, ...rest } = row
  return {
    ...rest,
    label: (shownMerchant ?? shownRawLabel) as T['shownRawLabel'],
  }
}
