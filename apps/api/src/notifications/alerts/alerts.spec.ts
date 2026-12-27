import '#/load-env'
import { eq } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AccountsService } from '#/accounts/accounts.service'
import { BudgetsService } from '#/budgets/budgets.service'
import { DatabaseService } from '#/database/database.service'
import { setOwner } from '#/database/owner-scope'
import * as schema from '#/database/schema'
import {
  accountsTable,
  budgetsTable,
  categoriesTable,
  envelopeMovementsTable,
  envelopesTable,
  notificationAlertsTable,
  notificationSettingsTable,
  pushSubscriptionsTable,
  recurringItemsTable,
  transactionsTable,
  usersTable,
} from '#/database/schema'
import { switchEveryModuleOn } from '#/database/request-scope/module-switches'
import { asSpecOwner } from '#/database/testing/spec-owner'
import type { EmailService } from '#/email/email.service'
import { EnvelopesService } from '#/envelopes/envelopes.service'
import { ForecastService } from '#/forecast/forecast.service'
import { normalizeLabel } from '#/common/labels/label'
import { RecurringService } from '#/recurring/recurring.service'
import { bankRows } from '#/transactions/testing/bank-rows'
import type { InsertTransaction } from '#/transactions/transactions.schema'
import { acceptedTerms } from '#/user/user.schema'
import { isAppPath, isSafeNotificationText } from '../notification-text'
import { NotificationsService } from '../notifications.service'
import type { PushSender } from '../web-push.service'
import { webPushOnly } from '../testing/web-push-only'
import { AlertsService, listNames, shownName } from './alerts.service'
import {
  almostLines,
  almostMessage,
  BudgetAlerts,
  overLines,
  overMessage,
} from './budget-alerts'
import {
  debitTomorrowMessage,
  expectedMessage,
  priceMessage,
  renewalMessage,
  SubscriptionAlerts,
} from './subscription-alerts'

/**
 * Budget, balance and subscription notifications (#725) against the test
 * database, with the real services and catalogue, a fake push service and
 * a fake mailer; every test rolled back. Synthetic data only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')

// Sunday 20 December 2026, noon in Paris (UTC+1): outside the quiet hours.
const NOW = new Date('2026-12-20T12:00:00+01:00')

describe('the texts', () => {
  const one = [{ subject: 'a', name: 'Courses', url: '/budget' }]
  const two = [
    { subject: 'a', name: 'Courses', url: '/budget' },
    { subject: 'b', name: 'Restaurants', url: '/budget' },
  ]
  const unnamed = [{ subject: 'a', name: null, url: '/subscriptions' }]

  it('never show an amount, and open a page of the app', () => {
    const messages = [
      overMessage(one),
      overMessage(two),
      almostMessage(one),
      priceMessage(unnamed),
      renewalMessage([{ ...one[0], days: 30 }]),
      expectedMessage(two),
      debitTomorrowMessage([
        {
          id: 'x',
          status: 'confirmed',
          direction: 'debit',
          categoryName: 'Électricité',
          active: true,
          ended: false,
          endedOn: null,
          nextExpectedDate: '2026-12-21',
          priceChangedOn: null,
          renewalReminder: false,
          renewalDate: null,
        },
      ]),
    ]
    for (const message of messages) {
      expect(isSafeNotificationText(message.title)).toBe(true)
      expect(isSafeNotificationText(message.body ?? '')).toBe(true)
      expect(isAppPath(message.url)).toBe(true)
    }
    expect(messages.map((m) => m.body)).toEqual([
      'Budget Courses dépassé',
      '2 budgets dépassés : Courses et Restaurants',
      'Courses : budget presque atteint',
      'Un abonnement a changé de prix',
      'Courses : renouvellement dans 30 j',
      '2 « Prévu » pas encore passés',
      'Demain : Électricité',
    ])
  })

  it('leave out a name that looks like a figure or cannot be read', () => {
    expect(shownName('Courses')).toBe('Courses')
    expect(shownName('Loyer 12,50')).toBeNull()
    expect(shownName('Carte 12345')).toBeNull()
    expect(shownName('Verrouillé')).toBeNull()
    expect(shownName('   ')).toBeNull()
    expect(listNames(['A', 'B', 'C', 'D'])).toBe('A, B et 2 autres')
  })

  it('tells « presque atteint » silently once the line is over', () => {
    const lines = [
      { categoryId: 'a', name: 'A', targetCents: 10_000, ownSpentCents: 8_000 },
      {
        categoryId: 'b',
        name: 'B',
        targetCents: 10_000,
        ownSpentCents: 12_000,
      },
      { categoryId: 'c', name: 'C', targetCents: 10_000, ownSpentCents: 7_999 },
    ]
    expect(almostLines('2026-12', lines, 80, [])).toEqual([
      { subject: '2026-12:a', name: 'A', url: '/budget', silent: false },
      { subject: '2026-12:b', name: 'B', url: '/budget', silent: true },
    ])
    expect(almostLines('2026-12', lines, 70, ['c'])).toHaveLength(1)
    expect(overLines('2026-12', lines).map((i) => i.subject)).toEqual([
      '2026-12:b',
    ])
  })
})

interface Fixture {
  tx: Tx
  alerts: AlertsService
  notifications: NotificationsService
  pushes: { title: string; body?: string; url: string }[]
  checking: string
  savings: string
  food: string
  dining: string
  /** A bank row of the checking account (default: an expense of 10 €). */
  bank: (row: Partial<InsertTransaction>) => Promise<string>
  /** Turns a kind on or off (with its options). */
  set: (
    kind: string,
    enabled: boolean,
    options?: Partial<typeof notificationSettingsTable.$inferInsert>,
  ) => Promise<void>
  /** Runs the checks, returns the bodies pushed by this run. */
  check: (now?: Date) => Promise<(string | undefined)[]>
}

describe.skipIf(!process.env.DATABASE_URL)('AlertsService (#725)', () => {
  let client: postgres.Sql
  let db: Db
  let sequence = 0

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })

  afterAll(async () => {
    await client.end()
  })

  async function inRollback(fn: (f: Fixture) => Promise<void>) {
    await db
      .transaction(async (tx) => {
        await asSpecOwner(tx)
        // Every module on: a kind of a switched-off one is never sent (#982).
        await switchEveryModuleOn(tx)
        const database = DatabaseService.within(tx)
        const pushes: Fixture['pushes'] = []
        const sender: PushSender = async (_subscription, payload) => {
          pushes.push(JSON.parse(payload) as Fixture['pushes'][number])
          return { statusCode: 201 }
        }
        const mailer = {
          sendMail: async () => undefined,
        } as unknown as EmailService
        const notifications = new NotificationsService(
          database,
          webPushOnly(database, sender),
          mailer,
        )
        const alerts = new AlertsService(database, notifications)
        const accounts = new AccountsService(database)
        const recurring = new RecurringService(database)
        new BudgetAlerts(
          alerts,
          new BudgetsService(database),
          new ForecastService(database, accounts, recurring),
          new EnvelopesService(database, accounts),
        ).onModuleInit()
        new SubscriptionAlerts(
          database,
          alerts,
          recurring,
          notifications,
        ).onModuleInit()
        await tx.insert(pushSubscriptionsTable).values({
          endpoint: 'https://fcm.googleapis.com/fcm/send/telephone',
          p256dh: 'B'.repeat(87),
          auth: 'a'.repeat(22),
          deviceName: 'iPhone',
        })
        const [checking, savings] = await tx
          .insert(accountsTable)
          .values([
            { name: 'Compte fictif', type: 'checking' },
            { name: 'Livret fictif', type: 'savings' },
          ])
          .returning({ id: accountsTable.id })
        const [food, dining] = await tx
          .insert(categoriesTable)
          .values([
            { name: 'Courses fictives', slug: 'courses-725', kind: 'expense' },
            { name: 'Sorties fictives', slug: 'sorties-725', kind: 'expense' },
          ])
          .returning({ id: categoriesTable.id })
        await tx.insert(budgetsTable).values([
          {
            categoryId: food.id,
            effectiveFrom: '2026-12-01',
            monthlyTargetCents: 10_000,
          },
          {
            categoryId: dining.id,
            effectiveFrom: '2026-12-01',
            monthlyTargetCents: 10_000,
          },
        ])
        const bank: Fixture['bank'] = async (row) => {
          const [created] = await tx
            .insert(transactionsTable)
            .values(
              await bankRows(tx, {
                accountId: checking.id,
                bookingDate: '2026-12-05',
                amountCents: -1_000,
                rawLabel: 'CB MAGASIN FICTIF',
                kind: 'expense' as const,
                dedupeHash: `alerts-spec-${++sequence}`,
                ...row,
              }),
            )
            .returning({ id: transactionsTable.id })
          return created.id
        }
        const set: Fixture['set'] = async (kind, enabled, options = {}) => {
          await tx
            .insert(notificationSettingsTable)
            .values({ kind, enabled, channel: 'push', ...options })
            .onConflictDoUpdate({
              target: [
                notificationSettingsTable.userId,
                notificationSettingsTable.kind,
              ],
              set: { enabled, ...options },
            })
        }
        // A history before December, so December is a month with data.
        await bank({
          bookingDate: '2026-11-30',
          amountCents: 500_000,
          kind: 'income',
          rawLabel: 'VIR SALAIRE FICTIF',
        })
        const check: Fixture['check'] = async (now = NOW) => {
          const before = pushes.length
          await alerts.check(now)
          return pushes.slice(before).map((push) => push.body)
        }
        await fn({
          tx,
          alerts,
          notifications,
          pushes,
          checking: checking.id,
          savings: savings.id,
          food: food.id,
          dining: dining.id,
          bank,
          set,
          check,
        })
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  /** Only the budget kinds on, so that each test hears one family. */
  async function budgetOnly(f: Fixture) {
    for (const kind of [
      'month_end_below_threshold',
      'price_changed',
      'prepaid_renewal',
    ]) {
      await f.set(kind, false)
    }
  }

  it('tells « Budget dépassé » once, and again only after going back under', () =>
    inRollback(async (f) => {
      await budgetOnly(f)
      await f.bank({ categoryId: f.food, amountCents: -6_000 })
      expect(await f.check()).toEqual([])
      await f.bank({
        categoryId: f.food,
        amountCents: -5_000,
        bookingDate: '2026-12-08',
      })
      expect(await f.check()).toEqual(['Budget Courses fictives dépassé'])
      // More spending: still over, never told twice.
      await f.bank({
        categoryId: f.food,
        amountCents: -2_000,
        bookingDate: '2026-12-09',
      })
      expect(await f.check()).toEqual([])
      // A refund brings it back under, then over again: told again.
      const refund = await f.bank({
        categoryId: f.food,
        amountCents: 4_000,
        bookingDate: '2026-12-10',
      })
      expect(await f.check()).toEqual([])
      expect(await f.tx.select().from(notificationAlertsTable)).toHaveLength(0)
      await f.tx
        .delete(transactionsTable)
        .where(eq(transactionsTable.id, refund))
      expect(await f.check()).toEqual(['Budget Courses fictives dépassé'])
    }))

  it('follows the settings: off sends nothing, « presque atteint » its threshold and categories', () =>
    inRollback(async (f) => {
      await budgetOnly(f)
      await f.set('budget_over', false)
      await f.bank({ categoryId: f.food, amountCents: -12_000 })
      expect(await f.check()).toEqual([])
      await f.set('budget_almost_reached', true, { thresholdPercent: 90 })
      // Over already: recorded, not told as « presque atteint ».
      await f.bank({ categoryId: f.dining, amountCents: -8_500 })
      expect(await f.check()).toEqual([])
      await f.bank({ categoryId: f.dining, amountCents: -600 })
      expect(await f.check()).toEqual([
        'Sorties fictives : budget presque atteint',
      ])
      // Narrowed to « Courses »: « Sorties » is no longer watched.
      await f.tx.insert(schema.notificationScopesTable).values({
        kind: 'budget_almost_reached',
        categoryId: f.food,
      })
      await f.tx.delete(notificationAlertsTable)
      expect(await f.check()).toEqual([])
    }))

  it('never counts a transfer between the user’s own accounts', () =>
    inRollback(async (f) => {
      await budgetOnly(f)
      await f.set('ahead_of_month', true)
      await f.bank({
        amountCents: -300_000,
        kind: 'transfer',
        counterpartAccountId: f.savings,
        rawLabel: 'VIR LIVRET FICTIF',
      })
      await f.bank({
        categoryId: f.food,
        amountCents: -100,
        bookingDate: '2026-12-10',
      })
      expect(await f.check()).toEqual([])
    }))

  it('compares a partial month like for like, never an empty one', () =>
    inRollback(async (f) => {
      await budgetOnly(f)
      await f.set('ahead_of_month', true)
      // Data to 5 December, read on the 20th: 50 € of 200 €.
      await f.bank({
        categoryId: f.food,
        amountCents: -5_000,
        bookingDate: '2026-12-05',
      })
      // Against today's pace (129 €) it is behind; against the 5th's (32 €)
      // it is ahead.
      expect(await f.check()).toEqual(['Tu dépenses plus vite que le mois'])
      expect(await f.check()).toEqual([])
    }))

  it('says nothing about a month with no data yet', () =>
    inRollback(async (f) => {
      await budgetOnly(f)
      await f.set('ahead_of_month', true)
      await f.set('budget_almost_reached', true)
      // Only an entry by hand in January: the month has no bank data.
      await f.tx.insert(transactionsTable).values(
        await bankRows(f.tx, {
          accountId: f.checking,
          bookingDate: '2027-01-02',
          amountCents: -50_000,
          rawLabel: 'Achat fictif',
          kind: 'expense' as const,
          categoryId: f.food,
          manual: true,
          dedupeHash: `alerts-spec-${++sequence}`,
        }),
      )
      await f.tx.insert(budgetsTable).values({
        categoryId: f.food,
        effectiveFrom: '2027-01-01',
        monthlyTargetCents: 10_000,
      })
      expect(await f.check(new Date('2027-01-03T12:00:00+01:00'))).toEqual([])
    }))

  it('tells the end of the month under the threshold once a month', () =>
    inRollback(async (f) => {
      for (const kind of ['budget_over', 'price_changed', 'prepaid_renewal']) {
        await f.set(kind, false)
      }
      await f.bank({ bookingDate: '2026-12-18', amountCents: -1_000 })
      // 4 990 € on the account, the threshold at 100 €: nothing.
      await f.set('month_end_below_threshold', true, { thresholdCents: 10_000 })
      expect(await f.check()).toEqual([])
      await f.set('month_end_below_threshold', true, {
        thresholdCents: 600_000,
      })
      expect(await f.check()).toEqual(['Fin de mois : sous ton seuil'])
      expect(await f.check()).toEqual([])
    }))

  it('tells an envelope filled and its due date, once each', () =>
    inRollback(async (f) => {
      await budgetOnly(f)
      await f.set('envelope_filled', true)
      await f.set('envelope_due', true, { delayDays: 7 })
      const [trip, gift] = await f.tx
        .insert(envelopesTable)
        .values([
          { name: 'Vacances', targetCents: 50_000, dueDate: '2027-01-15' },
          { name: 'Cadeaux', targetCents: 50_000, dueDate: '2026-12-25' },
        ])
        .returning({ id: envelopesTable.id })
      const start = (envelopeId: string, amountCents: number) =>
        f.tx.insert(envelopeMovementsTable).values({
          envelopeId,
          accountId: f.checking,
          amountCents,
          onDate: '2026-12-19',
          reason: 'start' as const,
        })
      await start(trip.id, 50_000)
      await start(gift.id, 10_000)
      expect((await f.check()).sort()).toEqual([
        'Cadeaux : il reste 5 jours',
        'Vacances : objectif atteint',
      ])
      expect(await f.check()).toEqual([])
    }))

  it('tells a subscription’s new price and a « Prévu » not arrived, by its category', () =>
    inRollback(async (f) => {
      await budgetOnly(f)
      await f.set('price_changed', true)
      await f.set('expected_not_arrived', true, { delayDays: 3 })
      const [streaming] = await f.tx
        .insert(categoriesTable)
        .values({ name: 'Streaming', slug: 'streaming-725', kind: 'expense' })
        .returning({ id: categoriesTable.id })
      const label = 'PRLV SEPA STREAMING FICTIF'
      for (const [day, cents] of [
        ['2026-09-12', -999],
        ['2026-10-12', -999],
        ['2026-11-12', -1_299],
      ] as const) {
        await f.bank({
          bookingDate: day,
          amountCents: cents,
          rawLabel: label,
          categoryId: streaming.id,
        })
      }
      const { merchantKey } = normalizeLabel(label, -999)
      const [item] = await f.tx
        .insert(recurringItemsTable)
        .values({
          accountId: f.checking,
          merchantKey: merchantKey!,
          direction: 'debit',
          name: 'Streaming fictif',
          categoryId: streaming.id,
          status: 'confirmed',
          isFixedCost: true,
          isSubscription: true,
          cadence: 'monthly',
          amountType: 'fixed',
          typicalAmountCents: 1_299,
          confidence: 0.9,
          lastSeenDate: '2026-11-12',
        })
        .returning({ id: recurringItemsTable.id })
      // Its December charge, created by Capi on the 12th, not in the
      // statement that goes to the 18th.
      await f.tx.insert(transactionsTable).values(
        await bankRows(f.tx, {
          accountId: f.checking,
          bookingDate: '2026-12-12',
          amountCents: -1_299,
          rawLabel: label,
          kind: 'expense' as const,
          categoryId: streaming.id,
          manual: true,
          expectedRecurringItemId: item.id,
          expectedOn: '2026-12-12',
          dedupeHash: `alerts-spec-${++sequence}`,
        }),
      )
      await f.bank({ bookingDate: '2026-12-18', amountCents: -100 })
      expect((await f.check()).sort()).toEqual([
        'Streaming : le prix a changé',
        'Streaming : pas encore passé',
      ])
      expect(await f.check()).toEqual([])
    }))

  it('tells a renewal 30 days before, a new subscription, and tomorrow’s debits the evening before', () =>
    inRollback(async (f) => {
      await budgetOnly(f)
      await f.set('prepaid_renewal', true)
      await f.set('subscription_detected', true)
      await f.set('debit_tomorrow', true, {
        remindAtMinute: 19 * 60,
        remindDays: 127,
      })
      const [energy, software] = await f.tx
        .insert(categoriesTable)
        .values([
          { name: 'Électricité', slug: 'electricite-725', kind: 'expense' },
          { name: 'Logiciels', slug: 'logiciels-725', kind: 'expense' },
        ])
        .returning({ id: categoriesTable.id })
      const series = async (
        label: string,
        days: readonly string[],
        cents: number,
        item: Partial<typeof recurringItemsTable.$inferInsert>,
      ) => {
        for (const day of days) {
          await f.bank({
            bookingDate: day,
            amountCents: cents,
            rawLabel: label,
          })
        }
        const { merchantKey } = normalizeLabel(label, cents)
        await f.tx.insert(recurringItemsTable).values({
          accountId: f.checking,
          merchantKey: merchantKey!,
          direction: 'debit',
          name: label,
          status: 'confirmed',
          isFixedCost: true,
          cadence: 'monthly',
          amountType: 'fixed',
          typicalAmountCents: -cents,
          confidence: 0.9,
          lastSeenDate: days[days.length - 1],
          ...item,
        })
      }
      await series(
        'PRLV ENERGIE FICTIVE',
        ['2026-09-21', '2026-10-21', '2026-11-21'],
        -6_000,
        { categoryId: energy.id, createsExpected: false },
      )
      await series('CB ANTIVIRUS FICTIF', ['2026-01-10'], -4_000, {
        categoryId: software.id,
        cadence: 'yearly',
        termMonths: 12,
      })
      await series(
        'PRLV MUSIQUE FICTIVE',
        ['2026-10-03', '2026-11-03', '2026-12-03'],
        -1_100,
        { status: 'suggested' },
      )
      await f.bank({ bookingDate: '2026-12-18', amountCents: -100 })
      expect((await f.check()).sort()).toEqual([
        'Logiciels : renouvellement dans 21 j',
        'Un abonnement détecté',
      ])
      // The evening before, at its time.
      const before = f.pushes.length
      await f.notifications.runReminders(new Date('2026-12-20T19:00:00+01:00'))
      expect(f.pushes.slice(before).map((p) => p.body)).toEqual([
        'Demain : Électricité',
      ])
    }))

  it('checks again only when the data or the day changed', () =>
    inRollback(async (f) => {
      await budgetOnly(f)
      await f.bank({ categoryId: f.food, amountCents: -11_000 })
      expect(await f.alerts.run(NOW)).toBe(1)
      await f.tx.delete(notificationAlertsTable)
      // Nothing new: not even looked at.
      expect(await f.alerts.run(NOW)).toBe(0)
      await f.bank({ categoryId: f.dining, amountCents: -100 })
      expect(await f.alerts.run(NOW)).toBe(1)
    }))

  it('never tells one user about another’s data', () =>
    inRollback(async (f) => {
      await budgetOnly(f)
      const owner = (
        await f.tx.select({ id: usersTable.id }).from(usersTable).limit(1)
      )[0]
      await f.bank({ categoryId: f.food, amountCents: -11_000 })
      const [friend] = await f.tx
        .insert(usersTable)
        .values({
          ...acceptedTerms(),
          email: 'ami-725@capi.test',
          name: 'Ami fictif',
        })
        .returning({ id: usersTable.id })
      await setOwner(f.tx, friend.id)
      expect(await f.check()).toEqual([])
      expect(owner).toBeDefined()
    }))
})
