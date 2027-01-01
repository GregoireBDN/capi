import type {
  TransactionDto,
  TransactionRecurringItemDto,
  TransactionRepaymentDto,
  TransactionShareDto,
  TransactionSplitDto,
} from './dto/transaction.dto'

/** A transaction as `selectTransactions` reads it. */
export type TransactionRow = Omit<
  TransactionDto,
  'category' | 'splits' | 'shares' | 'repayments' | 'recurringItem'
> & {
  categoryKey: string | null
  categorySlug: string | null
  categoryName: string | null
  categoryColor: string | null
  categoryIcon: NonNullable<TransactionDto['category']>['icon']
  categoryKind: TransactionDto['kind'] | null
  /** The subscription it was joined to (#938): read for `recurringItem`. */
  seriesItemId: string | null
}

/** A row as the API returns it. */
export function toDto(
  row: TransactionRow,
  {
    splits = [],
    shares = [],
    repayments = [],
    recurringItem = null,
  }: {
    splits?: TransactionSplitDto[]
    shares?: TransactionShareDto[]
    repayments?: TransactionRepaymentDto[]
    recurringItem?: TransactionRecurringItemDto | null
  },
): TransactionDto {
  const {
    categoryKey,
    categorySlug,
    categoryName,
    categoryColor,
    categoryIcon,
    categoryKind,
    seriesItemId: _series,
    ...transaction
  } = row
  return {
    ...transaction,
    category:
      categoryKey === null
        ? null
        : {
            id: categoryKey,
            slug: categorySlug!,
            name: categoryName!,
            color: categoryColor,
            icon: categoryIcon,
            kind: categoryKind!,
          },
    splits,
    shares,
    repayments,
    recurringItem,
  }
}
