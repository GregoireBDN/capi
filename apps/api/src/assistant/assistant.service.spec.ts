import '#/load-env'
import { sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AccountsService } from '#/accounts/accounts.service'
import { BudgetsService } from '#/budgets/budgets.service'
import { DashboardService } from '#/dashboard/dashboard.service'
import { TodosService } from '#/dashboard/todos/todos.service'
import { switchEveryModuleOn } from '#/database/request-scope/module-switches'
import * as schema from '#/database/schema'
import {
  budgetsTable,
  categoriesTable,
  contactsTable,
  recurringItemsTable,
  transactionsTable,
} from '#/database/schema'
import { asSpecOwner } from '#/database/testing/spec-owner'
import { EnvelopesService } from '#/envelopes/envelopes.service'
import { ForecastService } from '#/forecast/forecast.service'
import { ContactsService } from '#/owed/contacts.service'
import { LinkedService } from '#/owed/linked/linked.service'
import { OwedService } from '#/owed/owed.service'
import { RecurringService } from '#/recurring/recurring.service'
import { bankRows } from '#/transactions/testing/bank-rows'
import { TransactionsService } from '#/transactions/transactions.service'
import { AnswerBook } from './answers/answer-book'
import { PlanAnswers } from './answers/plan.answers'
import { SpendingAnswers } from './answers/spending.answers'
import { WorthAnswers } from './answers/worth.answers'
import { AssistantService } from './assistant.service'

/**
 * What the assistant answers, on the test database: each figure is the
 * page's service's. Every test runs in a transaction that is rolled back.
 * Synthetic data only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
/** 21 November 2026, mid-morning in Paris. */
const NOW = new Date('2026-11-21T10:00:00Z')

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
  const assistant = new AssistantService(
    database,
    new AnswerBook(
      new SpendingAnswers(database, transactions),
      new PlanAnswers(
        budgets,
        new ForecastService(database, accounts, recurring, owed),
        recurring,
        new TodosService(database, dashboard, owed, recurring),
      ),
      new WorthAnswers(
        dashboard,
        new EnvelopesService(database, accounts),
        new ContactsService(database, new LinkedService(database)),
      ),
    ),
  )
  return { assistant, accounts, budgets, dashboard, owed, transactions }
}

type Fixture = ReturnType<typeof assistantOn> & {
  tx: Tx
  accountId: string
  groceries: string
}

describe.skipIf(!process.env.DATABASE_URL)('AssistantService', () => {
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

  it('answers a category’s spending with the figure of Opérations', async () => {
    await withData(async ({ assistant, transactions, groceries }) => {
      const reply = await assistant.ask(
        { question: 'combien j’ai dépensé en courses ce mois-ci' },
        NOW,
      )
      const { expenseCents } = await transactions.summary({
        categoryId: groceries,
        month: '2026-11',
        kind: 'expense',
      })
      expect(reply).toMatchObject({
        shape: 'figure',
        title: 'Courses',
        thing: { kind: 'category', id: groceries },
        amountCents: -expenseCents,
        caption: 'dépensés en novembre',
        note: 'Relevés jusqu’au 12 novembre',
        link: {
          page: '/transactions',
          operations: { month: '2026-11', categoryId: groceries, q: null },
        },
      })
      expect(reply.amountCents).toBe(5_750)
    })
  })

  it('adds up its rows to the whole month’s figure', async () => {
    await withData(async ({ assistant, groceries }) => {
      expect(
        await assistant.ask(
          { question: 'combien j’ai dépensé ce mois-ci' },
          NOW,
        ),
      ).toMatchObject({
        title: 'Dépenses',
        amountCents: 5_750,
        rows: [{ kind: 'category', id: groceries, amountCents: 5_750 }],
      })
    })
  })

  it('follows on: other days, then another subject', async () => {
    await withData(async ({ assistant }) => {
      const first = await assistant.ask(
        { question: 'combien j’ai dépensé en courses ce mois-ci' },
        NOW,
      )
      const [followUp] = first.followUps
      expect(followUp).toBe('Et en octobre ?')
      const second = await assistant.ask(
        { question: followUp, previous: first.about ?? undefined },
        NOW,
      )
      expect(second).toMatchObject({ title: 'Courses', amountCents: 3_000 })
      const third = await assistant.ask(
        { question: 'et chez Superette', previous: second.about ?? undefined },
        NOW,
      )
      expect(third).toMatchObject({
        title: 'Superette',
        amountCents: 3_000,
        caption: 'dépensés en octobre',
      })
    })
  })

  it('never gives the whole total for a shop it does not find', async () => {
    await withData(async ({ assistant }) => {
      const reply = await assistant.ask(
        { question: 'combien j’ai dépensé chez Introuvable ce mois-ci' },
        NOW,
      )
      expect(reply).toMatchObject({
        shape: 'text',
        title: 'Rien en novembre avec « Introuvable ».',
        amountCents: null,
        followUps: ['Combien j’ai dépensé en novembre ?'],
      })
    })
  })

  it('answers what is left with the figures of Budget', async () => {
    await withData(async ({ assistant, budgets }) => {
      const { items, totals } = await budgets.month('2026-11', undefined, NOW)
      expect(
        await assistant.ask(
          { question: 'il reste combien pour les courses' },
          NOW,
        ),
      ).toMatchObject({
        amountCents: items[0].remainingCents,
        caption: 'restants en novembre',
        gauge: { usedCents: 5_750, totalCents: 10_000 },
      })
      expect(
        await assistant.ask(
          { question: 'Que reste-t-il dans mon budget ?' },
          NOW,
        ),
      ).toMatchObject({ title: 'Budget', amountCents: totals.remainingCents })
    })
  })

  it('answers balances and worth with the figures of the dashboard', async () => {
    await withData(async ({ assistant, dashboard }) => {
      const { netWorth } = await dashboard.overview(undefined, { now: NOW })
      const ask = (question: string) => assistant.ask({ question }, NOW)
      expect(await ask('combien j’ai sur mes comptes')).toMatchObject({
        amountCents: netWorth.cashCents,
        rows: [{ kind: 'account', name: 'Compte Démo' }],
      })
      expect(await ask('mon patrimoine')).toMatchObject({
        amountCents: netWorth.totalCents,
      })
    })
  })

  it('answers what a person owes with the figure of their page', async () => {
    await withData(async ({ assistant, groceries, owed, tx }) => {
      const [{ id }] = await tx
        .insert(contactsTable)
        .values({ name: 'Camille Test' })
        .returning({ id: contactsTable.id })
      const ask = () =>
        assistant.ask({ question: 'combien me doit Camille' }, NOW)
      expect(await ask()).toMatchObject({
        shape: 'text',
        title: 'Tout est réglé avec Camille Test.',
      })
      await owed.createDebt({
        contactId: id,
        billCents: 2_000,
        partCents: 2_000,
        categoryId: groceries,
        bookingDate: '2026-11-10',
      })
      const { iOwe } = await owed.summary(NOW)
      expect(await ask()).toMatchObject({
        shape: 'figure',
        amountCents: iOwe.totalCents,
        caption: 'à lui rendre',
      })
    })
  })

  it('lists the operations it finds', async () => {
    await withData(async ({ assistant }) => {
      const reply = await assistant.ask({ question: 'cherche superette' }, NOW)
      expect(reply).toMatchObject({ caption: '2 opérations' })
      expect(reply.rows.map(({ date }) => date)).toEqual([
        '2026-11-05',
        '2026-10-04',
      ])
    })
  })

  it('offers choices when lost, then answers the one picked', async () => {
    await withData(async ({ assistant }) => {
      const question = 'le détail de ce paiement en courses'
      const lost = await assistant.ask({ question }, NOW)
      expect(lost).toMatchObject({
        shape: 'choices',
        amountCents: null,
        about: null,
      })
      expect(lost.choices.length).toBeGreaterThan(1)
      expect(
        await assistant.ask({ question, intent: 'spending' }, NOW),
      ).toMatchObject({ title: 'Courses', amountCents: 5_750, choices: [] })
    })
  })

  it('follows on to one subscription by its name', async () => {
    await withData(async ({ assistant, tx, accountId }) => {
      await tx.insert(recurringItemsTable).values(
        ['Musique Test', 'Films Test'].map((name, at) => ({
          accountId,
          merchantKey: name.toUpperCase(),
          direction: 'debit' as const,
          name,
          status: 'confirmed' as const,
          isFixedCost: true,
          isSubscription: true,
          cadence: 'monthly' as const,
          amountType: 'fixed' as const,
          typicalAmountCents: 1_000 + at * 500,
          confidence: 1,
          lastSeenDate: '2026-11-03',
        })),
      )
      const all = await assistant.ask(
        { question: 'Combien coûtent mes abonnements ?' },
        NOW,
      )
      expect(all).toMatchObject({ amountCents: 2_500 })
      expect(
        await assistant.ask(
          { question: 'et Musique Test ?', previous: all.about ?? undefined },
          NOW,
        ),
      ).toMatchObject({ title: 'Musique Test', amountCents: 1_000 })
    })
  })

  it('says a module is switched off, and shows no figure of it', async () => {
    await withData(async ({ assistant, tx }) => {
      await tx.execute(sql`
        update user_modules set enabled = false where module = 'subscriptions'`)
      expect(
        await assistant.ask({ question: 'mes abonnements' }, NOW),
      ).toMatchObject({
        shape: 'text',
        title: '« Abonnements » n’est pas affiché.',
        amountCents: null,
        rows: [],
        link: { page: '/settings/modules' },
      })
    })
  })
})
