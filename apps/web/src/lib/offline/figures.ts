import type {
  DashboardAccountDto,
  EnvelopeDto,
  TransactionDto,
} from '#/api/types.gen'

/**
 * What Capi shows when it opens without a connection (#1295, the owner's
 * « Trois boutons, l'essentiel »): the checking accounts' balances, the
 * tracked budgets and the month's operations, as they were at `at`. Kept
 * encrypted beside the names adding needs (`lists.ts`), and forgotten with
 * them. Never savings, investments, notes, shares or contacts.
 */
export interface KeptFigures {
  /** When they were read, in milliseconds. */
  at: number
  /** The month (`YYYY-MM`) of the budgets and operations. */
  month: string
  accounts: Pick<DashboardAccountDto, 'id' | 'name' | 'balanceCents'>[]
  budgets: KeptBudget[]
  operations: KeptOperation[]
}

export type KeptBudget = Pick<
  EnvelopeDto,
  | 'categoryId'
  | 'name'
  | 'color'
  | 'icon'
  | 'targetCents'
  | 'spentCents'
  | 'remainingCents'
  | 'paceCents'
  | 'aheadOfPace'
>

export interface KeptOperation extends Pick<
  TransactionDto,
  'id' | 'bookingDate' | 'amountCents' | 'kind'
> {
  /** As the list shows it: the merchant, or the bank's label. */
  label: string
  category: Pick<KeptBudget, 'name' | 'color' | 'icon'> | null
  /** Split between several categories: `category` is then null. */
  split: boolean
}
