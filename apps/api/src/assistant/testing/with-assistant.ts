import '#/load-env'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, vi } from 'vitest'
import { AccountsService } from '#/accounts/accounts.service'
import { BudgetsService } from '#/budgets/budgets.service'
import { DashboardService } from '#/dashboard/dashboard.service'
import { TodosService } from '#/dashboard/todos/todos.service'
import { switchEveryModuleOn } from '#/database/request-scope/module-switches'
import * as schema from '#/database/schema'
import {
  budgetsTable,
  categoriesTable,
  transactionsTable,
} from '#/database/schema'
import { asSpecOwner } from '#/database/testing/spec-owner'
import { CryptoPricesService } from '#/crypto/crypto-prices.service'
import { CryptoService } from '#/crypto/crypto.service'
import type { PriceProvider } from '#/crypto/price-provider'
import { WalletSyncService } from '#/crypto/wallet-sync/wallet-sync.service'
import { DocumentsService } from '#/documents/documents.service'
import { EnvelopesService } from '#/envelopes/envelopes.service'
import { ForecastService } from '#/forecast/forecast.service'
import { FuelService } from '#/fuel/fuel.service'
import { InvestmentsService } from '#/investments/investments.service'
import { CategorySharesService } from '#/owed/category-shares.service'
import { ContactsService } from '#/owed/contacts.service'
import { LinkedService } from '#/owed/linked/linked.service'
import { OwedService } from '#/owed/owed.service'
import { PayslipsService } from '#/payslips/payslips.service'
import { DividendProposalsService } from '#/positions/dividend-proposals.service'
import { DividendsService } from '#/positions/dividends.service'
import { RecurringService } from '#/recurring/recurring.service'
import { SavingsService } from '#/savings/savings.service'
import { bankRows } from '#/transactions/testing/bank-rows'
import { ManualTransactionsService } from '#/transactions/manual-transactions.service'
import { TransactionsService } from '#/transactions/transactions.service'
import { YearReviewService } from '#/year-review/year-review.service'
import { AnswerBook } from '../answers/answer-book'
import { CarsAnswers } from '../answers/cars.answers'
import { ComingBack } from '../answers/coming-back'
import { DocumentsAnswers } from '../answers/documents.answers'
import { HoldingsAnswers } from '../answers/holdings.answers'
import { OverviewAnswers } from '../answers/overview.answers'
import { PayslipsAnswers } from '../answers/payslips.answers'
import { PlanAnswers } from '../answers/plan.answers'
import { ReviewAnswers } from '../answers/review.answers'
import { SpendingAnswers } from '../answers/spending.answers'
import { SubscriptionsAnswers } from '../answers/subscriptions.answers'
import { TripsAnswers } from '../answers/trips.answers'
import { WorthAnswers } from '../answers/worth.answers'
import { AssistantService } from '../assistant.service'
import { BudgetDrafts } from '../drafts/budget.drafts'
import { CancellationDrafts } from '../drafts/cancellation.drafts'
import { DebtDrafts } from '../drafts/debt.drafts'
import { EnvelopeDrafts } from '../drafts/envelope.drafts'
import { FilingDrafts } from '../drafts/filing.drafts'
import { OperationDrafts } from '../drafts/operation.drafts'
import { RepaymentDrafts } from '../drafts/repayment.drafts'
import { ShareDrafts } from '../drafts/share.drafts'
import { TripDrafts } from '../drafts/trip.drafts'
import { ValueDrafts } from '../drafts/value.drafts'
import { WithPerson } from '../drafts/with-person'
import { OwnWordsService } from '../own-words.service'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
/** 21 November 2026, mid-morning in Paris. */
export const NOW = new Date('2026-11-21T10:00:00Z')

/** The rows of the vault alone: no spec writes a file. */
const NO_FILES = {} as never

function assistantOn(tx: Tx) {
  const database = { db: tx } as never
  const accounts = new AccountsService(database)
  const transactions = new TransactionsService(database)
  const recurring = new RecurringService(database)
  const budgets = new BudgetsService(database)
  const owed = new OwedService(database, recurring)
  const dashboard = new DashboardService(
    database,
    accounts,
    transactions,
    budgets,
  )
  const envelopes = new EnvelopesService(database, accounts)
  const crypto = cryptoOn(database, accounts)
  const investments = new InvestmentsService(database, accounts, crypto)
  const savings = new SavingsService(database, accounts, investments)
  const years = new YearReviewService(database, accounts, recurring, envelopes)
  years.now = () => NOW
  const comingBack = new ComingBack(recurring)
  const dividends = new DividendsService(database, accounts)
  const payslips = new PayslipsService(database)
  const documents = new DocumentsService(database, NO_FILES)
  const fuel = new FuelService(database, new LinkedService(database))
  const spending = new SpendingAnswers(database, transactions, comingBack)
  const plan = new PlanAnswers(
    budgets,
    new ForecastService(database, accounts, recurring, owed),
    new SubscriptionsAnswers(comingBack),
    new TodosService(
      database,
      dashboard,
      owed,
      recurring,
      new DividendProposalsService(database, accounts),
    ),
  )
  const worth = new WorthAnswers(
    dashboard,
    envelopes,
    new ContactsService(database, new LinkedService(database)),
    accounts,
  )
  const envelopeDrafts = new EnvelopeDrafts(envelopes)
  const linked = new LinkedService(database)
  const contacts = new ContactsService(database, linked)
  const categoryShares = new CategorySharesService(database, linked)
  const withPerson = new WithPerson(database, contacts, categoryShares)
  const manual = new ManualTransactionsService(database, transactions)
  const debtDrafts = new DebtDrafts(transactions, manual)
  const operationDrafts = new OperationDrafts(
    database,
    transactions,
    manual,
    withPerson,
    debtDrafts,
  )
  const assistant = new AssistantService(
    database,
    new AnswerBook(
      spending,
      plan,
      worth,
      new ReviewAnswers(
        database,
        accounts,
        dashboard,
        savings,
        transactions,
        years,
      ),
      new HoldingsAnswers(investments, crypto, dashboard, accounts, dividends),
      new PayslipsAnswers(payslips),
      new DocumentsAnswers(database, documents),
      new TripsAnswers(fuel),
      new CarsAnswers(database, fuel, transactions),
      new OverviewAnswers(database, spending, plan, worth),
      new BudgetDrafts(budgets, envelopeDrafts),
      envelopeDrafts,
      operationDrafts,
      new ShareDrafts(transactions, operationDrafts, withPerson, debtDrafts),
      new RepaymentDrafts(database, contacts, linked, transactions),
      new CancellationDrafts(recurring, comingBack),
      new FilingDrafts(transactions, manual),
      new TripDrafts(fuel),
      new ValueDrafts(accounts, investments),
    ),
  )
  return {
    assistant,
    accounts,
    budgets,
    categoryShares,
    contacts,
    crypto,
    dashboard,
    dividends,
    envelopes,
    fuel,
    investments,
    owed,
    payslips,
    recurring,
    savings,
    transactions,
    years,
    words: new OwnWordsService(database),
  }
}

/** Made-up prices. */
const COIN_PRICES: Record<string, string> = {
  bitcoin: '60000',
  ethereum: '2500.5',
}

/** Two coins with a price, and no chain to read. */
function cryptoOn(database: never, accounts: AccountsService) {
  const provider = {
    fetchEurPrices: vi.fn((ids: readonly string[]) =>
      Promise.resolve(
        new Map(
          ids
            .filter((id) => id in COIN_PRICES)
            .map((id) => [id, COIN_PRICES[id]] as const),
        ),
      ),
    ),
    searchAssets: vi.fn(() => Promise.resolve([])),
  }
  return new CryptoService(
    database,
    accounts,
    new CryptoPricesService(database, {
      provider: provider as unknown as PriceProvider,
      ttlMs: 60_000,
    }),
    new WalletSyncService(database, {
      bitcoin: null,
      evm: null,
      tokens: null,
      intervalMs: 60_000,
    }),
  )
}

type Fixture = ReturnType<typeof assistantOn> & {
  tx: Tx
  accountId: string
  groceries: string
}

/**
 * The assistant on the test database, each test in a transaction that is
 * rolled back. Synthetic data only.
 */
export function assistantSpec() {
  let client: postgres.Sql
  let db: Db

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })
  afterAll(() => client.end())

  /** A checking account, two shops in October and November, a budget. */
  async function withData(fn: (f: Fixture) => Promise<void>) {
    await db
      .transaction(async (tx) => {
        await asSpecOwner(tx)
        await switchEveryModuleOn(tx)
        const services = assistantOn(tx)
        const { id: accountId } = await services.accounts.create({
          name: 'Compte Démo',
          type: 'checking',
        })
        const [{ id: groceries }] = await tx
          .insert(categoriesTable)
          .values({ slug: 'groceries', name: 'Courses', kind: 'expense' })
          .returning({ id: categoriesTable.id })
        const spent = (day: string, amountCents: number, rawLabel: string) => ({
          accountId,
          bookingDate: day,
          amountCents,
          rawLabel,
          kind: 'expense' as const,
          categoryId: groceries,
          dedupeHash: `assistant-${day}-${amountCents}`,
        })
        await tx
          .insert(transactionsTable)
          .values(
            await bankRows(tx, [
              spent('2026-10-04', -3_000, 'CB SUPERETTE TEST'),
              spent('2026-11-05', -4_250, 'CB SUPERETTE TEST'),
              spent('2026-11-12', -1_500, 'CB MARCHE FACTICE'),
            ]),
          )
        await tx.insert(budgetsTable).values({
          categoryId: groceries,
          effectiveFrom: '2026-10-01',
          monthlyTargetCents: 10_000,
        })
        await fn({ tx, accountId, groceries, ...services })
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  return withData
}
