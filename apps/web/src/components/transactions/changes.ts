import type {
  BulkUpdateTransactionsDto,
  UpdateTransactionDto,
} from '#/api/types.gen'

/** Changes the page can apply, to one transaction or (without note) many. */
export type TransactionChanges = Omit<UpdateTransactionDto, 'ruleId'>
export type BulkChanges = Omit<BulkUpdateTransactionsDto, 'ids' | 'ruleId'>
