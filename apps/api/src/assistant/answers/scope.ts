import { monthOf } from '#/common/calendar'
import { foldForMatch } from '#/common/fold-for-match'
import type { Executor } from '#/coverage'
import {
  categoryTotals,
  type MerchantTotal,
  merchantTotals,
  type TransactionDto,
  type TransactionsService,
} from '#/transactions'
import type { AssistantRowDto } from '../dto/reply.dto'
import { ACCOUNT_TYPE_TITLES } from '../reading/account-words'
import type { QuestionPeriod } from '../reading/period'
import { type Asked, capital, type Reply, ROWS_SHOWN } from './answer'

export type Kind = 'expense' | 'income'

interface Days {
  readonly from?: string
  readonly to?: string
}
type ListQuery = Parameters<TransactionsService['list']>[0]
type Summary = Awaited<ReturnType<TransactionsService['summary']>>

interface Listing extends Pick<ListQuery, 'sort'> {
  readonly limit?: number
  /** The very amount said. */
  readonly amount?: number | null
  /** Nothing under it, unless the question said an amount. */
  readonly least?: number
}

/**
 * The operations a question is about, whatever is asked of them: a
 * category, a shop, one or several accounts, amounts. Every answer on
 * operations counts and lists through it, so they always agree.
 */
export class Scope {
  /** Null: every account. Empty: a type of account the user has not. */
  private readonly accounts: readonly string[] | null
  private readonly q: string | null

  constructor(
    private readonly transactions: TransactionsService,
    private readonly asked: Asked,
    /** Null: transfers too, when looking for an operation. */
    readonly kind: Kind | null,
  ) {
    const { details, known } = asked
    this.accounts = details.accountId
      ? [details.accountId]
      : details.accountType &&
        known.accounts
          .filter(({ type }) => type === details.accountType)
          .map(({ id }) => id)
    this.q = details.sought
  }

  /** « Ma carte resto », when there is none. */
  get missingAccount(): string | null {
    const { accountType } = this.asked.details
    return accountType && this.accounts?.length === 0
      ? ACCOUNT_TYPE_TITLES[accountType]
      : null
  }

  /** Narrowed by nothing: all that went out, or came in. */
  get isEverything(): boolean {
    const { categoryId, minCents, maxCents } = this.asked.details
    return [categoryId, this.accounts, this.q, minCents, maxCents].every(
      (one) => one === null,
    )
  }

  filters({ from, to }: Days, accountId?: string) {
    const { categoryId, minCents, maxCents } = this.asked.details
    return {
      kind: this.kind ?? undefined,
      from,
      to,
      categoryId: categoryId ?? undefined,
      accountId,
      q: this.q ?? undefined,
      minAmountCents: minCents ?? undefined,
      maxAmountCents: maxCents ?? undefined,
    }
  }

  private each<T>(read: (accountId?: string) => Promise<T>): Promise<T[]> {
    return Promise.all(
      this.accounts === null ? [read()] : this.accounts.map((id) => read(id)),
    )
  }

  /** What they come to, never signed, and how many they are. */
  async total(days: Days): Promise<{ cents: number; count: number }> {
    const summaries = await this.each((accountId) =>
      this.transactions.summary(this.filters(days, accountId)),
    )
    const sum = (of: (summary: Summary) => number) =>
      summaries.reduce((total, summary) => total + of(summary), 0)
    return {
      cents:
        this.kind === 'income'
          ? sum(({ incomeCents }) => incomeCents)
          : 0 - sum(({ expenseCents }) => expenseCents),
      count: sum(({ count }) => count),
    }
  }

  /** The operations themselves, the first ones of an order. */
  async list(
    days: Days,
    { sort = 'date_desc', limit = ROWS_SHOWN, amount, least }: Listing = {},
  ): Promise<{ items: TransactionDto[]; total: number }> {
    const { minCents } = this.asked.details
    const between = {
      ...(least && { minAmountCents: minCents ?? least }),
      ...(amount != null && { minAmountCents: amount, maxAmountCents: amount }),
    }
    const pages = await this.each((accountId) =>
      this.transactions.list({
        ...this.filters(days, accountId),
        ...between,
        sort,
        limit,
      }),
    )
    return {
      items: pages
        .flatMap(({ items }) => items)
        .sort(ORDERS[sort])
        .slice(0, limit),
      total: pages.reduce((sum, { total }) => sum + total, 0),
    }
  }

  /** The shops they were made at, by their sums or by the visits. */
  async shops(
    db: Executor,
    days: Days,
    often: boolean,
  ): Promise<MerchantTotal[]> {
    const lists = await this.each((accountId) =>
      merchantTotals(db, this.filters(days, accountId)),
    )
    const shops = added(lists.flat(), ({ name }) => foldForMatch(name)).filter(
      ({ name, categoryId }) => this.isBought(name, categoryId),
    )
    if (often) shops.sort((a, b) => b.count - a.count)
    return shops.slice(0, ROWS_SHOWN)
  }

  /** Not a rent, an insurance nor a tax: paid to someone, nothing bought. */
  isBought(name: string, categoryId: string | null): boolean {
    const { categories, subscriptions } = this.asked.known
    const known = foldForMatch(name)
    const slug = categories.find(({ id }) => id === categoryId)?.slug
    return (
      !(slug && NO_SHOP.has(slug)) &&
      !subscriptions.some((one) => foldForMatch(one) === known)
    )
  }

  /** The categories they are filed in, the one with the most first. */
  async categories(
    db: Executor,
    days: Days,
    limit = ROWS_SHOWN,
  ): Promise<Awaited<ReturnType<typeof categoryTotals>>> {
    const all = Number.MAX_SAFE_INTEGER
    const lists = await this.each((accountId) =>
      categoryTotals(db, this.filters(days, accountId), all),
    )
    return added(lists.flat(), ({ categoryId }) => categoryId).slice(0, limit)
  }

  /** « Restaurants & cafés », « Carrefour », null for everything. */
  get title(): string | null {
    const { details, known } = this.asked
    const named =
      known.accounts.find(({ id }) => id === details.accountId) ??
      known.categories.find(({ id }) => id === details.categoryId)
    return (
      (this.q && capital(this.q)) ??
      named?.name ??
      (details.accountType && ACCOUNT_TYPE_TITLES[details.accountType])
    )
  }

  /** The same, « Dépenses » or « Revenus » for everything. */
  get name(): string {
    return this.title ?? NAMES[this.kind ?? 'any']
  }

  get thing(): Reply['thing'] {
    const { categoryId, accountId } = this.asked.details
    if (this.q) return { kind: 'shop', id: this.q }
    if (accountId) return { kind: 'account', id: accountId }
    if (categoryId) return { kind: 'category', id: categoryId }
    return { kind: 'page', id: '/transactions' }
  }

  /** Opérations on the same figures: it lists one month, or them all. */
  link(period: QuestionPeriod | null): Reply['link'] {
    const { categoryId, accountId } = this.asked.details
    const month = period && monthOf(period.from)
    return {
      label: 'Opérations',
      page: '/transactions',
      operations: {
        month: period && month === monthOf(period.to) ? month : null,
        categoryId,
        accountId,
        q: this.q,
      },
      period: null,
    }
  }
}

/** What is paid, but at no shop. */
const NO_SHOP: ReadonlySet<string> = new Set([
  'rent',
  'energy',
  'insurance',
  'telecom',
  'taxes',
  'bank_fees',
  'cash_withdrawal',
  'subscriptions',
])

/** The totals of several accounts as one list, the largest first. */
function added<T extends { readonly amountCents: number; count?: number }>(
  totals: readonly T[],
  keyOf: (total: T) => string,
): T[] {
  const sums = new Map<string, T>()
  for (const one of totals) {
    const before = sums.get(keyOf(one))
    sums.set(keyOf(one), {
      ...one,
      amountCents: (before?.amountCents ?? 0) + one.amountCents,
      ...(one.count && { count: (before?.count ?? 0) + one.count }),
    })
  }
  return [...sums.values()].sort(
    (a, b) => Math.abs(b.amountCents) - Math.abs(a.amountCents),
  )
}

const NAMES = {
  expense: 'Dépenses',
  income: 'Revenus',
  any: 'Opérations',
} as const

const ORDERS: Record<
  NonNullable<ListQuery['sort']>,
  (a: TransactionDto, b: TransactionDto) => number
> = {
  date_desc: (a, b) => b.bookingDate.localeCompare(a.bookingDate),
  date_asc: (a, b) => a.bookingDate.localeCompare(b.bookingDate),
  amount_asc: (a, b) => a.amountCents - b.amountCents,
  amount_desc: (a, b) => b.amountCents - a.amountCents,
}

export const operationRow = (item: TransactionDto): AssistantRowDto => ({
  kind: 'operation',
  id: item.id,
  name: item.merchant?.trim() || item.rawLabel,
  amountCents: item.amountCents,
  date: item.bookingDate,
})
