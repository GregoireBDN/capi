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
  | 'category'
  | 'splits'
  | 'shares'
  | 'repayments'
  | 'recurringItem'
  | 'justForMe'
> & {
  /** Its shares were said by hand (#1879): read for `justForMe`. */
  sharingByHand: boolean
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
    sharingByHand,
    ...transaction
  } = row
  return {
    ...transaction,
    justForMe: sharingByHand && shares.length === 0,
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
