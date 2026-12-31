import { monthOf } from '#/common/calendar'
import { foldForMatch } from '#/common/fold-for-match'
import type { Executor } from '#/coverage'
import {
  categoryTotals,
  type DayTotal,
  dayTotals,
  type MerchantTotal,
  merchantTotals,
  type TransactionDto,
  type TransactionsService,
} from '#/transactions'
import type { AssistantRowDto } from '../dto/reply.dto'
import { ACCOUNT_TYPE_TITLES } from '../reading/account-words'
import type { QuestionPeriod } from '../reading/period'
import type { OneThing } from '../reading/several'
import { type Asked, capital, type Reply, ROWS_SHOWN } from './answer'

/** A refund is money in that gives back something paid (#1834). */
export type Kind = 'expense' | 'income' | 'refund'

interface Days {
  readonly from?: string
  readonly to?: string
}
type ListQuery = Parameters<TransactionsService['list']>[0]
type Summary = Awaited<ReturnType<TransactionsService['summary']>>

interface Total {
  readonly cents: number
  readonly count: number
}

interface Listing extends Pick<ListQuery, 'sort'> {
  readonly limit?: number
  /** The very amount said. */
  readonly amount?: number | null
  /** Nothing under it, unless the question said an amount. */
  readonly least?: number
  /** Not those Capi only expects (« Prévu »): said apart. */
  readonly there?: boolean
}

export interface Listed {
  readonly items: readonly TransactionDto[]
  readonly total: number
  /** « Prévu », on no statement yet; filled when `there` is asked. */
  readonly awaited: readonly TransactionDto[]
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
  /** « Courses et restos »: each of them. One, or nothing, most often. */
  private readonly things: readonly OneThing[]
  /** « Tout sauf le loyer »: what is left out of them. */
  private readonly out: readonly OneThing[]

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
    const { others } = details
    this.things = [details, ...others.filter(({ out }) => !out)]
    this.out = others.filter(({ out }) => out)
  }

  /** « Ma carte resto », when there is none. */
  get missingAccount(): string | null {
    const { accountType } = this.asked.details
    return accountType && this.accounts?.length === 0
      ? ACCOUNT_TYPE_TITLES[accountType]
      : null
  }

  /** What it lists came in: its biggest is the highest. */
  get isMoneyIn(): boolean {
    return this.kind === 'income' || this.kind === 'refund'
  }

  /** Narrowed by nothing: all that went out, or came in. */
  get isEverything(): boolean {
    const { categoryId, minCents, maxCents, others } = this.asked.details
    return (
      others.length === 0 &&
      [categoryId, this.accounts, this.q, minCents, maxCents].every(
        (one) => one === null,
      )
    )
  }

  /** A category or a shop alone: enough to say all there is on it. */
  get isOneThing(): boolean {
    const { categoryId } = this.asked.details
    return this.things.length === 1 && (categoryId ?? this.q) !== null
  }

  /** One shop, by its name: every operation is called like the answer. */
  get isShop(): boolean {
    return this.q !== null && this.things.length === 1
  }

  private filters(
    { from, to }: Days,
    accountId?: string,
    { categoryId, sought }: OneThing = this.things[0],
  ) {
    const { minCents, maxCents } = this.asked.details
    return {
      kind: this.kind === 'refund' ? undefined : (this.kind ?? undefined),
      refund: this.kind === 'refund' || undefined,
      from,
      to,
      categoryId: categoryId ?? undefined,
      accountId,
      q: sought ?? undefined,
      minAmountCents: minCents ?? undefined,
      maxAmountCents: maxCents ?? undefined,
    }
  }

  /** On each account, for each of `things`. */
  private each<T>(
    days: Days,
    read: (filters: ReturnType<Scope['filters']>) => Promise<T>,
    things = this.things,
  ): Promise<T[]> {
    const accounts = this.accounts ?? [undefined]
    return Promise.all(
      things.flatMap((one) =>
        accounts.map((id) => read(this.filters(days, id, one))),
      ),
    )
  }

  /** What they come to, never signed, and how many they are. */
  async total(days: Days): Promise<Total> {
    const [kept, taken] = await Promise.all([
      this.sum(days, this.things),
      this.sum(days, this.leftOut),
    ])
    return { cents: kept.cents - taken.cents, count: kept.count - taken.count }
  }

  /** « Mes restos sauf Quick »: the operations of both, taken away. */
  private get leftOut(): OneThing[] {
    return this.things.flatMap((kept) =>
      this.out
        // Nothing of the rent is among the groceries.
        .filter(({ categoryId }) => !categoryId || !kept.categoryId)
        .map(({ categoryId, sought }) => ({
          categoryId: categoryId ?? kept.categoryId,
          sought: sought ?? kept.sought,
        })),
    )
  }

  private async sum(days: Days, things: readonly OneThing[]): Promise<Total> {
    const summaries = await this.each(
      days,
      (filters) => this.transactions.summary(filters),
      things,
    )
    const all = (of: (summary: Summary) => number) =>
      summaries.reduce((total, summary) => total + of(summary), 0)
    return {
      cents: SUMS[this.kind ?? 'expense'](all),
      count: all(({ count }) => count),
    }
  }

  /** What each of them comes to: « courses et restos », one row each. */
  async apart(days: Days): Promise<AssistantRowDto[]> {
    if (this.things.length < 2) return []
    return Promise.all(
      this.things.map(async (one) => ({
        ...this.named(one),
        amountCents: (await this.sum(days, [one])).cents,
        date: null,
      })),
    )
  }

  private named({ categoryId, sought }: OneThing) {
    const { categories } = this.asked.known
    return categoryId
      ? {
          kind: 'category' as const,
          id: categoryId,
          name: categories.find(({ id }) => id === categoryId)?.name ?? '',
        }
      : { kind: 'shop' as const, id: sought ?? '', name: capital(sought ?? '') }
  }

  private isLeftOut({ name, categoryId }: Filed): boolean {
    return this.out.some(({ categoryId: out, sought }) =>
      sought
        ? foldForMatch(name).includes(foldForMatch(sought))
        : out === categoryId,
    )
  }

  /** The operations themselves, the first ones of an order. */
  async list(
    days: Days,
    {
      sort = 'date_desc',
      limit = ROWS_SHOWN,
      amount,
      least,
      there = false,
    }: Listing = {},
  ): Promise<Listed> {
    const { minCents } = this.asked.details
    const between = {
      ...(least && { minAmountCents: minCents ?? least }),
      ...(amount != null && { minAmountCents: amount, maxAmountCents: amount }),
    }
    const pages = await this.each(days, (filters) =>
      this.transactions.list({
        ...filters,
        ...between,
        sort,
        // What is left out is among them.
        limit: this.out.length > 0 || there ? Math.max(limit, AMONG) : limit,
      }),
    )
    const { count: taken } = await this.sum(days, this.leftOut)
    const found = pages
      .flatMap(({ items }) => items)
      .filter((item) => !this.isLeftOut(filed(item)))
      .sort(ORDERS[sort])
    const awaited = there ? found.filter(isAwaited) : []
    return {
      items: found.filter((item) => !awaited.includes(item)).slice(0, limit),
      total:
        pages.reduce((sum, { total }) => sum + total, 0) -
        taken -
        awaited.length,
      awaited,
    }
  }

  /** What each day comes to; the rent hides nothing when all is asked. */
  async days(db: Executor, days: Days): Promise<DayTotal[]> {
    const lists = await this.each(days, (filters) => dayTotals(db, filters))
    const bills = this.isEverything && this.kind === 'expense'
    return lists
      .flat()
      .filter(
        ({ categoryId }) =>
          !(bills && this.isBill(categoryId)) &&
          !this.isLeftOut({ name: '', categoryId }),
      )
  }

  /** The shops they were made at, by their sums or by the visits. */
  async shops(
    db: Executor,
    days: Days,
    often: boolean,
  ): Promise<MerchantTotal[]> {
    const lists = await this.each(days, (filters) =>
      merchantTotals(db, filters),
    )
    const shops = added(lists.flat(), ({ name }) => foldForMatch(name)).filter(
      (shop) =>
        this.isBought(shop.name, shop.categoryId) && !this.isLeftOut(shop),
    )
    if (often) shops.sort((a, b) => b.count - a.count)
    return shops.slice(0, ROWS_SHOWN)
  }

  /** Not a rent, an insurance nor a tax: paid to someone, nothing bought. */
  isBought(name: string, categoryId: string | null): boolean {
    const known = foldForMatch(name)
    return (
      !this.isBill(categoryId) &&
      !this.asked.known.subscriptions.some((one) => foldForMatch(one) === known)
    )
  }

  private isBill(categoryId: string | null): boolean {
    const { categories } = this.asked.known
    const slug = categories.find(({ id }) => id === categoryId)?.slug
    return Boolean(slug && NO_SHOP.has(slug))
  }

  /** The categories they are filed in, the one with the most first. */
  async categories(
    db: Executor,
    days: Days,
    limit = ROWS_SHOWN,
  ): Promise<Awaited<ReturnType<typeof categoryTotals>>> {
    const all = Number.MAX_SAFE_INTEGER
    const lists = await this.each(days, (filters) =>
      categoryTotals(db, filters, all),
    )
    return added(lists.flat(), ({ categoryId }) => categoryId)
      .filter((category) => !this.isLeftOut(category))
      .slice(0, limit)
  }

  /** « Courses, Compte courant », « Carrefour », null for everything. */
  get title(): string | null {
    const things = this.things.filter(
      ({ categoryId, sought }) => categoryId ?? sought,
    )
    const said = [
      things.map((one) => this.named(one).name).join(' et '),
      this.accountName,
    ]
    return said.filter(Boolean).join(', ') || null
  }

  private get accountName(): string | undefined {
    const { details, known } = this.asked
    return details.accountType
      ? ACCOUNT_TYPE_TITLES[details.accountType]
      : known.accounts.find(({ id }) => id === details.accountId)?.name
  }

  /** The same, « Dépenses » or « Revenus » for everything. */
  get name(): string {
    const name = this.title ?? NAMES[this.kind ?? 'any']
    if (this.out.length === 0) return name
    const out = this.out.map((one) => this.named(one).name).join(' et ')
    return `${name} sans ${out}`
  }

  get thing(): Reply['thing'] {
    const { categoryId, accountId } = this.asked.details
    if (this.things.length > 1) return EVERYTHING
    if (this.q) return { kind: 'shop', id: this.q }
    if (categoryId) return { kind: 'category', id: categoryId }
    if (accountId) return { kind: 'account', id: accountId }
    return EVERYTHING
  }

  /** Their rows; not the one the figure says already, its shop the title. */
  rows(
    items: readonly TransactionDto[],
    said?: TransactionDto,
  ): AssistantRowDto[] {
    return items
      .filter((item) => !(this.isShop && item === said))
      .map(operationRow)
  }

  /** Opérations on the same figures: it lists one month, or them all. */
  link(period: QuestionPeriod | null): Reply['link'] {
    const { categoryId, accountId } = this.asked.details
    // The page narrows to one of them only: better all than a part.
    const alone = this.things.length === 1
    const month = period && monthOf(period.from)
    return {
      label: 'Opérations',
      page: '/transactions',
      operations: {
        month: period && month === monthOf(period.to) ? month : null,
        categoryId: alone ? categoryId : null,
        accountId,
        q: alone ? this.q : null,
        refund: this.kind === 'refund',
      },
      period: null,
    }
  }
}

/** What a summary comes to, never signed. */
const SUMS: Record<Kind, (all: SumOf) => number> = {
  expense: (all) => 0 - all(({ expenseCents }) => expenseCents),
  income: (all) => all(({ incomeCents }) => incomeCents),
  // Filed with what it pays back; a category of its own was an income.
  refund: (all) => all(({ netCents }) => netCents),
}
type SumOf = (of: (summary: Summary) => number) => number

const EVERYTHING = { kind: 'page', id: '/transactions' } as const

/** What an operation, a shop or a category is filed under. */
interface Filed {
  readonly name: string
  readonly categoryId: string | null
}
const filed = ({ merchant, rawLabel, categoryId }: TransactionDto): Filed => ({
  name: `${merchant ?? ''} ${rawLabel}`,
  categoryId,
})

const isAwaited = ({ expectedRecurringItemId }: TransactionDto) =>
  expectedRecurringItemId !== null

/** Enough to find a few operations once some are left out. */
const AMONG = 100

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
  refund: 'Remboursements',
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
