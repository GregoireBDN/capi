import fastifyCookie from '@fastify/cookie'
import { Logger, ValidationPipe } from '@nestjs/common'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import * as bcrypt from 'bcryptjs'
import { eq, sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { AppModule } from '#/app.module'
import { userKeysTable } from '#/auth/keys/user-keys.schema'
import {
  setUserTextEncryption,
  TextLockedError,
} from '#/common/encryption/user-text'
import { createFastifyAdapter } from '#/config/fastify-adapter'
import { TodosService } from '#/dashboard/todos/todos.service'
import { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import { addDays, addMonths, parisToday } from '#/common/calendar'
import { ExpectedChargesJob } from '#/recurring/expected-charges.job'
import { ForecastService } from '#/forecast'
import { RecurringService } from '#/recurring/recurring.service'
import { switchEveryModuleOn } from '#/database/request-scope/module-switches'
import { AlertsService } from '#/notifications/alerts/alerts.service'
import { SubscriptionAlerts } from '#/notifications/alerts/subscription-alerts'
import type { ReminderContext } from '#/notifications/notification-hooks'
import { NotificationsService } from '#/notifications/notifications.service'
import { ContactChargesJob } from '#/owed/contact-charges.job'
import { bankRows } from '#/transactions/testing/bank-rows'
import { acceptedTerms, usersTable } from '#/user/user.schema'

/**
 * Jobs and the user's key (ADR 0011 B5, #749), through the real Nest +
 * Fastify stack and the test database: a job writes the labels of a moved
 * user sealed to their public key, reads none of their text (not even what
 * it wrote), and the user's next request that holds the key reads them and
 * makes them `ut:v1:`. Each test runs in a rolled-back transaction.
 */

vi.mock('#/config/logger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('#/config/logger')>()
  return { ...actual, loggerParams: { pinoHttp: { level: 'silent' } } }
})

type Db = PostgresJsDatabase<typeof schema>
const ROLLBACK = Symbol('rollback')
const EMAIL = 'job-owner@example.test'
const PASSWORD = 'correct horse battery staple'

// Synthetic words, searched for in the raw rows afterwards.
const LABEL = 'PRLV SEPA STREAMFAKEZ ABONNEMENT'
const NOTE = 'notesecretez'
/** The subscription's name, made from the label by the detection. */
const NAME = 'Streamfakez Abonnement'
const SECRET = /streamfakez/i

describe.skipIf(!process.env.DATABASE_URL)(
  'Jobs and the user key (HTTP)',
  () => {
    let app: NestFastifyApplication
    let client: postgres.Sql
    let db: Db
    let currentTx: Db | undefined
    let passwordHash: string

    beforeAll(async () => {
      setUserTextEncryption(true)
      client = postgres(process.env.DATABASE_URL!, { max: 1 })
      db = drizzle(client, { schema })
      // A real DatabaseService on the test's transaction, so that the owner
      // scope (and its keys) runs as in the app.
      const database = Object.create(DatabaseService.prototype) as object
      Object.defineProperty(database, 'fixed', {
        get() {
          if (!currentTx) throw new Error('No test transaction is open')
          return currentTx
        },
      })
      Object.assign(database, { ping: () => Promise.resolve() })
      const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(DatabaseService)
        .useValue(database)
        .compile()
      app = moduleRef.createNestApplication<NestFastifyApplication>(
        createFastifyAdapter(),
        { logger: false },
      )
      await app.register(fastifyCookie)
      app.useGlobalPipes(
        new ValidationPipe({
          whitelist: true,
          forbidNonWhitelisted: true,
          transform: true,
        }),
      )
      app.setGlobalPrefix('api')
      await app.init()
      await app.getHttpAdapter().getInstance().ready()
      passwordHash = await bcrypt.hash(PASSWORD, 4)
    })

    afterAll(async () => {
      setUserTextEncryption(undefined)
      await app?.close()
      await client?.end()
    })

    let ipCounter = 0
    const nextIp = () => {
      ipCounter += 1
      return `198.51.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`
    }

    function call(
      method: 'GET' | 'POST' | 'PATCH',
      url: string,
      { cookie, payload }: { cookie?: string; payload?: object } = {},
    ) {
      return app.inject({
        method,
        url,
        remoteAddress: nextIp(),
        headers: cookie ? { cookie } : {},
        payload,
      })
    }

    async function login(): Promise<Record<string, string>> {
      const res = await call('POST', '/api/auth/login', {
        payload: { email: EMAIL, password: PASSWORD },
      })
      expect(res.statusCode, res.body).toBe(200)
      return Object.fromEntries(
        res.cookies.filter((c) => c.value).map((c) => [c.name, c.value]),
      )
    }

    const cookieOf = (cookies: Record<string, string>, without?: string) =>
      Object.entries(cookies)
        .filter(([name]) => name !== without)
        .map(([name, value]) => `${name}=${value}`)
        .join('; ')

    interface Owner {
      id: string
      tx: Db
      accountId: string
    }

    async function asOwner(fn: (owner: Owner) => Promise<void>) {
      await db
        .transaction(async (tx) => {
          currentTx = tx
          const [owner] = await tx
            .insert(usersTable)
            .values({
              ...acceptedTerms(),
              email: EMAIL,
              name: 'Job Owner',
              passwordHash,
              role: 'user',
              emailVerifiedAt: new Date(),
            })
            .returning({ id: usersTable.id })
          await tx.execute(
            sql`select set_config('app.user_id', ${owner.id}, true)`,
          )
          const [account] = await tx
            .insert(schema.accountsTable)
            .values({ name: 'Compte test', type: 'checking' })
            .returning({ id: schema.accountsTable.id })
          await fn({ id: owner.id, tx, accountId: account.id })
          throw ROLLBACK
        })
        .catch((error: unknown) => {
          if (error !== ROLLBACK) throw error
        })
        .finally(() => {
          currentTx = undefined
        })
    }

    /**
     * Five monthly charges up to November 5, made a confirmed subscription
     * that creates its charge in advance (#661), with a note.
     */
    async function subscription({ tx, accountId }: Owner) {
      await tx.insert(schema.transactionsTable).values(
        await bankRows(
          tx,
          Array.from({ length: 5 }, (_, i) => ({
            accountId,
            bookingDate: addMonths('2026-11-05', i - 4),
            amountCents: -1_099,
            rawLabel: LABEL,
            kind: 'expense' as const,
            dedupeHash: `job-spec-${i}`,
          })),
        ),
      )
      const recurring = new RecurringService({ db: tx } as never)
      await recurring.detect('2026-11-06')
      const [item] = await recurring.list('suggested', '2026-11-06')
      await recurring.confirm([item.id], '2026-11-06')
      await tx
        .update(schema.recurringItemsTable)
        .set({ createsExpected: true, notes: NOTE })
        .where(eq(schema.recurringItemsTable.id, item.id))
    }

    async function expectedLabels(tx: Db) {
      return tx.execute<{ raw_label: string; merchant: string }>(sql`
      select raw_label, merchant from transactions
       where expected_recurring_item_id is not null`)
    }

    async function keysOf(tx: Db, userId: string) {
      const [row] = await tx
        .select({
          movedAt: userKeysTable.textEncryptedAt,
          sealedAt: userKeysTable.sealedTextAt,
        })
        .from(userKeysTable)
        .where(eq(userKeysTable.userId, userId))
      return row
    }

    const DECEMBER_6 = new Date('2026-12-06T09:00:00Z')

    it("a job writes a moved user's expected charge under their key, from the name's copies (#839)", async () => {
      await asOwner(async (owner) => {
        await subscription(owner)
        const cookies = await login()
        const cookie = cookieOf(cookies)
        await call('GET', '/api/transactions', { cookie })
        expect((await keysOf(owner.tx, owner.id)).movedAt).not.toBeNull()
        // The sweep moved the name and merchant and left copies of the name.
        const [item] = await owner.tx.execute<Record<string, string>>(sql`
          select name, merchant_key, merchant_key_index, expected_raw_label,
                 expected_merchant from recurring_items`)
        for (const column of [
          'name',
          'merchant_key',
          'expected_raw_label',
          'expected_merchant',
        ]) {
          expect(item[column]).toMatch(/^ut:v1:/)
        }
        expect(item.merchant_key_index).toMatch(/^[0-9a-f]{64}$/)

        // The night's run, the user away.
        const created = await app.get(ExpectedChargesJob).run(DECEMBER_6)
        expect(created).toBe(1)
        const [charge] = await expectedLabels(owner.tx)
        expect(charge.raw_label).toMatch(/^ut:v1:/)
        expect(charge.merchant).toMatch(/^ut:v1:/)
        expect((await keysOf(owner.tx, owner.id)).sealedAt).toBeNull()
        const dump = await owner.tx.execute<{ row: string }>(
          sql`select row_to_json(t)::text as row from transactions t
              union all select row_to_json(r)::text from recurring_items r`,
        )
        expect(dump.map((r) => r.row).join('\n')).not.toMatch(SECRET)

        // The next request with the key reads it.
        const list = await call('GET', '/api/transactions', { cookie })
        expect(list.statusCode, list.body).toBe(200)
        const items = list.json<{ items: { rawLabel: string }[] }>().items
        expect(items.filter((item) => item.rawLabel === LABEL)).toHaveLength(5)
        expect(items.filter((item) => item.rawLabel === NAME)).toHaveLength(1)
      })
    })

    it('no job can read a label, a note or what it sealed', async () => {
      await asOwner(async (owner) => {
        await subscription(owner)
        const cookies = await login()
        await call('GET', '/api/transactions', { cookie: cookieOf(cookies) })
        await app.get(ExpectedChargesJob).run(DECEMBER_6)
        const database = app.get(DatabaseService)
        const asJob = <T>(fn: () => Promise<T>) =>
          database.asOwner(owner.id, () => database.db.transaction(() => fn()))
        // Bank rows and the charge it wrote (`ut:v1:`).
        for (const manual of [false, true]) {
          await expect(
            asJob(() =>
              database.db
                .select({ label: schema.transactionsTable.rawLabel })
                .from(schema.transactionsTable)
                .where(eq(schema.transactionsTable.manual, manual)),
            ),
          ).rejects.toBeInstanceOf(TextLockedError)
        }
        await expect(
          asJob(() =>
            database.db
              .select({ notes: schema.recurringItemsTable.notes })
              .from(schema.recurringItemsTable),
          ),
        ).rejects.toBeInstanceOf(TextLockedError)
        // Nor a subscription's name or merchant (#839).
        for (const column of [
          schema.recurringItemsTable.name,
          schema.recurringItemsTable.merchantKey,
        ]) {
          await expect(
            asJob(() =>
              database.db
                .select({ value: column })
                .from(schema.recurringItemsTable),
            ),
          ).rejects.toBeInstanceOf(TextLockedError)
        }
        // Nor write a note: only a label and a merchant are sealed.
        await expect(
          asJob(() =>
            database.db.update(schema.recurringItemsTable).set({ notes: 'X' }),
          ),
        ).rejects.toBeInstanceOf(TextLockedError)
      })
    })

    /**
     * A last month to close with a bank row to review, a budget with a note,
     * an investment without a recent value, a contact's open share and every
     * « À faire » reminder on: a text under the key at each step.
     */
    async function thingsToDo({ tx, accountId }: Owner) {
      await switchEveryModuleOn(tx)
      const [category] = await tx
        .insert(schema.categoriesTable)
        .values({ slug: 'job_todo', name: 'Courses', kind: 'expense' })
        .returning()
      const [pea] = await tx
        .insert(schema.accountsTable)
        .values({ name: 'PEA test', type: 'brokerage' })
        .returning()
      await tx.insert(schema.balanceSnapshotsTable).values({
        accountId: pea.id,
        date: '2026-08-31',
        valueCents: 100_000,
        note: NOTE,
      })
      await tx.insert(schema.transactionsTable).values(
        await bankRows(tx, [
          {
            accountId,
            bookingDate: '2026-11-10',
            amountCents: -2_500,
            rawLabel: LABEL,
            kind: 'expense' as const,
            needsReview: true,
            dedupeHash: 'job-todo-1',
          },
        ]),
      )
      await tx.insert(schema.budgetsTable).values({
        categoryId: category.id,
        effectiveFrom: '2026-11-01',
        monthlyTargetCents: 30_000,
        note: NOTE,
      })
      const [contact] = await tx
        .insert(schema.contactsTable)
        .values({ name: 'Camille Fictive', matchLabels: ['CAMILLE'] })
        .returning()
      await tx.insert(schema.notificationSettingsTable).values(
        (['prepare_budget', 'to_review', 'investment_values'] as const).map(
          (kind) => ({
            kind,
            enabled: true,
            channel: 'push' as const,
            ...(kind === 'to_review'
              ? {}
              : { remindAtMinute: 600, remindDays: 127 }),
          }),
        ),
      )
      return { categoryId: category.id, contactId: contact.id }
    }

    /** The kinds a run of the reminders sends, as the job, the user away. */
    async function remindersSent(owner: Owner, now: Date) {
      const service = app.get(NotificationsService)
      const notify = vi.spyOn(service, 'notify')
      const warn = vi.spyOn(Logger.prototype, 'warn')
      try {
        await app
          .get(DatabaseService)
          .asOwner(owner.id, () => service.runReminders(now))
        expect(warn).not.toHaveBeenCalled()
        return notify.mock.calls.map(([kind]) => kind).sort()
      } finally {
        notify.mockRestore()
        warn.mockRestore()
      }
    }

    // A Saturday at 19 h in Paris: every reminder's time has come.
    const SATURDAY = new Date('2026-12-05T18:00:00Z')

    it('the « À faire » reminders go for a moved user (#1368)', async () => {
      await asOwner(async (owner) => {
        await thingsToDo(owner)
        const cookie = cookieOf(await login())
        await call('GET', '/api/transactions', { cookie })
        expect((await keysOf(owner.tx, owner.id)).movedAt).not.toBeNull()
        const [stored] = await owner.tx.execute<{ note: string }>(
          sql`select note from budgets`,
        )
        expect(stored.note).toMatch(/^ut:v1:/)

        expect(await remindersSent(owner, SATURDAY)).toEqual([
          'close_month',
          'investment_values',
          'statement_to_import',
          'to_review',
        ])

        // Closed, and no budget in effect: it is the budget's turn.
        const closed = await call('POST', '/api/month-close/2026-11/close', {
          cookie,
        })
        expect(closed.statusCode, closed.body).toBe(200)
        await owner.tx.update(schema.budgetsTable).set({
          monthlyTargetCents: null,
        })
        const sunday = new Date('2026-12-06T18:00:00Z')
        expect(await remindersSent(owner, sunday)).toEqual(['prepare_budget'])
      })
    })

    it("a job writes a contact's monthly charge for a moved user (#1368)", async () => {
      await asOwner(async (owner) => {
        const { categoryId, contactId } = await thingsToDo(owner)
        await owner.tx.insert(schema.contactChargesTable).values({
          contactId,
          categoryId,
          name: NAME,
          billCents: 3_000,
          partCents: 1_500,
          dayOfMonth: 20,
          startsOn: '2026-12-20',
        })
        // The sweep leaves copies of the name for the job.
        await call('GET', '/api/transactions', {
          cookie: cookieOf(await login()),
        })
        const written = await app
          .get(ContactChargesJob)
          .run(new Date('2027-02-01T09:00:00Z'))
        expect(written).toBe(2)
      })
    })

    /**
     * What each alert of #725 looks at, with a text under the key beside
     * it: two budgets (one over, one nearly), a confirmed subscription whose
     * charge of December 5 (written by the detection) did not come by the
     * 11th, a suggested one, a prepaid plan to
     * renew in January, an envelope filled and one due, and every kind on.
     */
    async function thingsToTell(owner: Owner) {
      const { tx, accountId } = owner
      await switchEveryModuleOn(tx)
      const [food, outings] = await tx
        .insert(schema.categoriesTable)
        .values([
          { slug: 'job_food', name: 'Courses', kind: 'expense' },
          { slug: 'job_outings', name: 'Sorties', kind: 'expense' },
        ])
        .returning()
      const categoryId = food.id
      await tx.insert(schema.budgetsTable).values(
        [
          { categoryId, monthlyTargetCents: 30_000 },
          { categoryId: outings.id, monthlyTargetCents: 40_000 },
        ].map((budget) => ({
          ...budget,
          effectiveFrom: '2026-11-01',
          note: NOTE,
        })),
      )
      await subscription(owner)
      await tx
        .update(schema.recurringItemsTable)
        .set({ categoryId: outings.id })
      const spent = (
        bookingDate: string,
        amountCents: number,
        category: string | null,
        dedupeHash: string,
      ) => ({
        accountId,
        bookingDate,
        amountCents,
        rawLabel: 'CARTE MAGASINFAKEZ',
        kind: 'expense' as const,
        categoryId: category,
        dedupeHash,
      })
      const [plan] = await tx
        .insert(schema.transactionsTable)
        .values(
          await bankRows(tx, [
            spent('2026-12-03', -35_000, categoryId, 'job-alert-1'),
            spent('2026-12-11', -33_000, outings.id, 'job-alert-2'),
            {
              ...spent('2026-01-02', -12_000, null, 'job-alert-3'),
              rawLabel: 'CARTE ASSURFAKEZ ANNUEL',
            },
            ...Array.from({ length: 5 }, (_, i) => ({
              ...spent(
                addMonths('2026-12-08', i - 4),
                -2_099,
                null,
                `job-alert-series-${i}`,
              ),
              rawLabel: 'PRLV SEPA SALLEFAKEZ MENSUEL',
            })),
          ]),
        )
        .returning({ id: schema.transactionsTable.id })
        .then((rows) => [rows[2]])
      const recurring = new RecurringService({ db: tx } as never)
      await recurring.declarePrepaid({ transactionId: plan.id, termMonths: 12 })
      await recurring.detect('2026-12-11')
      const [filled, due] = await tx
        .insert(schema.envelopesTable)
        .values([
          { name: 'Vacances', targetCents: 10_000 },
          { name: 'Cadeaux', targetCents: 50_000, dueDate: '2026-12-20' },
        ])
        .returning({ id: schema.envelopesTable.id })
      await tx.insert(schema.envelopeMovementsTable).values(
        [filled, due].map((envelope) => ({
          envelopeId: envelope.id,
          accountId,
          amountCents: 10_000,
          onDate: '2026-12-01',
          reason: 'start' as const,
          note: NOTE,
        })),
      )
      await tx
        .insert(schema.notificationSettingsTable)
        .values(
          (
            [
              'budget_almost_reached',
              'ahead_of_month',
              'envelope_filled',
              'envelope_due',
              'expected_not_arrived',
              'subscription_detected',
            ] as const
          ).map((kind) => ({ kind, enabled: true, channel: 'push' as const })),
        )
    }

    /** The kinds a run of the alerts tells, as the job, the user away. */
    async function alertsTold(owner: Owner, now: Date) {
      const notify = vi.spyOn(app.get(NotificationsService), 'notify')
      const warn = vi.spyOn(Logger.prototype, 'warn')
      try {
        await app
          .get(DatabaseService)
          .asOwner(owner.id, () => app.get(AlertsService).check(now))
        expect(warn).not.toHaveBeenCalled()
        return notify.mock.calls
          .map(([kind, message]) => `${kind}: ${message.body}`)
          .sort()
      } finally {
        notify.mockRestore()
        warn.mockRestore()
      }
    }

    const DECEMBER_12 = new Date('2026-12-12T09:00:00Z')

    it('the budget and subscription alerts go for a moved user (#1373)', async () => {
      await asOwner(async (owner) => {
        await thingsToTell(owner)
        const cookie = cookieOf(await login())
        await call('GET', '/api/transactions', { cookie })
        expect((await keysOf(owner.tx, owner.id)).movedAt).not.toBeNull()
        const [stored] = await owner.tx.execute<{ name: string }>(
          sql`select name from envelopes limit 1`,
        )
        expect(stored.name).toMatch(/^ut:v1:/)

        // Told while the user was there, before the night's run.
        await owner.tx
          .insert(schema.notificationAlertsTable)
          .values({ kind: 'month_end_below_threshold', subject: '2026-12' })

        // Names of categories only: an envelope's is under the key.
        expect(await alertsTold(owner, DECEMBER_12)).toEqual([
          'ahead_of_month: Tu dépenses plus vite que le mois',
          'budget_almost_reached: Sorties : budget presque atteint',
          'budget_over: Budget Courses dépassé',
          'envelope_due: Une enveloppe : il reste 8 jours',
          'envelope_filled: Une enveloppe a atteint son objectif',
          'expected_not_arrived: Sorties : pas encore passé',
          'prepaid_renewal: Un renouvellement dans 21 j',
          'subscription_detected: Un abonnement détecté',
        ])
        // Told once: the end of the month still under the threshold (0 €,
        // nothing came in) is not told again, nor forgotten.
        expect(await alertsTold(owner, DECEMBER_12)).toEqual([])
        const kept = await owner.tx
          .select({ subject: schema.notificationAlertsTable.subject })
          .from(schema.notificationAlertsTable)
          .where(
            eq(
              schema.notificationAlertsTable.kind,
              'month_end_below_threshold',
            ),
          )
        expect(kept).toEqual([{ subject: '2026-12' }])

        const evening = await app
          .get(DatabaseService)
          .asOwner(owner.id, () =>
            app
              .get(SubscriptionAlerts)
              .debitTomorrow({ today: '2027-01-04' } as ReminderContext),
          )
        // After the charge of December 5, as the subscription's page says.
        expect(evening).toMatchObject({
          occurrence: '2027-01-05',
          message: { body: 'Demain : Sorties' },
        })
      })
    })

    it('« Remboursements à lier » goes for a moved user, from what « À faire » kept (#1374)', async () => {
      await asOwner(async (owner) => {
        const { tx, accountId } = owner
        const { contactId } = await thingsToDo(owner)
        await tx.insert(schema.notificationSettingsTable).values({
          kind: 'repayments_to_link',
          enabled: true,
          channel: 'push',
        })
        // A dinner shared with the contact, then their transfer of the
        // share: « À faire » looks from the real today.
        const today = parisToday()
        const [dinner, transfer] = await tx
          .insert(schema.transactionsTable)
          .values(
            await bankRows(tx, [
              {
                accountId,
                bookingDate: addDays(today, -10),
                amountCents: -9_000,
                rawLabel: 'CARTE RESTOFAKEZ',
                kind: 'expense' as const,
                dedupeHash: 'job-repayment-1',
              },
              {
                accountId,
                bookingDate: addDays(today, -2),
                amountCents: 3_000,
                rawLabel: 'VIR SEPA CAMILLE FICTIVE',
                kind: 'income' as const,
                dedupeHash: 'job-repayment-2',
              },
            ]),
          )
          .returning({ id: schema.transactionsTable.id })
        const [share] = await tx
          .insert(schema.receivablesTable)
          .values({
            direction: 'owed_to_me',
            transactionId: dinner.id,
            contactId,
            amountCents: 3_000,
          })
          .returning({ id: schema.receivablesTable.id })
        const cookies = await login()
        const cookie = cookieOf(cookies)
        await call('GET', '/api/transactions', { cookie })
        expect((await keysOf(tx, owner.id)).movedAt).not.toBeNull()

        const database = app.get(DatabaseService)
        const todos = app.get(TodosService)
        /** The repayments a job counts, the user away. */
        const counted = async (now: Date) => {
          const list = await database.asOwner(owner.id, () =>
            database.db.transaction(() => todos.forReminders(now)),
          )
          const todo = list.todos.find((t) => t.kind === 'repayment')
          return todo?.kind === 'repayment' ? todo.count : 0
        }
        // 19 h or 20 h in Paris, on the next days: the digest's time.
        const evening = (days: number) =>
          new Date(`${addDays(today, days)}T18:00:00Z`)

        // Nothing kept yet: the job cannot tell, and reads no label.
        expect(await counted(evening(1))).toBe(0)

        // The user reads « À faire »: the transfer's id is kept, no text.
        const shown = await call('GET', '/api/dashboard/todos', { cookie })
        expect(shown.statusCode, shown.body).toBe(200)
        expect(shown.json().todos).toContainEqual(
          expect.objectContaining({ kind: 'repayment', count: 1 }),
        )
        const kept = await tx.execute<{ row: string }>(
          sql`select row_to_json(r)::text as row from repayments_to_link r`,
        )
        expect(kept).toHaveLength(1)
        expect(kept[0].row).toContain(transfer.id)
        expect(kept[0].row).not.toMatch(/camille|ut:v1:/i)

        expect(await counted(evening(1))).toBe(1)
        expect(await remindersSent(owner, evening(1))).toContain(
          'repayments_to_link',
        )

        // A locked session lists none, and forgets nothing.
        const locked = await call('GET', '/api/dashboard/todos', {
          cookie: cookieOf(cookies, 'data_key'),
        })
        expect(locked.statusCode, locked.body).toBe(200)
        expect(locked.json().todos).not.toContainEqual(
          expect.objectContaining({ kind: 'repayment' }),
        )
        expect(await counted(evening(1))).toBe(1)

        // Linked since: not counted, without another reading of « À faire ».
        const linked = await call('POST', '/api/receivables/payments', {
          cookie,
          payload: {
            transactionId: transfer.id,
            items: [{ receivableId: share.id, amountCents: 3_000 }],
          },
        })
        expect(linked.statusCode, linked.body).toBeLessThan(300)
        expect(await counted(evening(2))).toBe(0)
        expect(await remindersSent(owner, evening(2))).not.toContain(
          'repayments_to_link',
        )
      })
    })

    /** `value` without the texts a job leaves blank. */
    const withoutNames = (value: unknown): unknown =>
      JSON.parse(
        JSON.stringify(value, (key, field: unknown) =>
          ['name', 'accountName', 'merchantKey', 'searchText'].includes(key)
            ? undefined
            : field,
        ),
      )

    it('« Fin de mois sous le seuil » and « Prix changé » go for a moved user, from the rows kept (#1376)', async () => {
      await asOwner(async (owner) => {
        const { tx, accountId } = owner
        await switchEveryModuleOn(tx)
        // The real today: the forecast's and the subscriptions' pages read it.
        const today = parisToday()
        const yesterday = addDays(today, -1)
        const row = (
          bookingDate: string,
          amountCents: number,
          rawLabel: string,
          dedupeHash: string,
        ) => ({
          accountId,
          bookingDate,
          amountCents,
          rawLabel,
          kind: (amountCents < 0 ? 'expense' : 'income') as 'expense',
          dedupeHash,
        })
        // Six monthly charges up to yesterday, the last at a new price, and
        // day-to-day spending in the months before.
        await tx.insert(schema.transactionsTable).values(
          await bankRows(tx, [
            row(addMonths(yesterday, -6), 300_000, 'VIR SALAIREFAKEZ', 'p-in'),
            ...Array.from({ length: 6 }, (_, i) =>
              row(
                addMonths(yesterday, i - 5),
                i < 5 ? -1_099 : -1_299,
                LABEL,
                `p-series-${i}`,
              ),
            ),
            ...Array.from({ length: 3 }, (_, i) =>
              row(
                addMonths(yesterday, -1 - i),
                -30_000,
                `CARTE ${['MAGASIN', 'EPICERIE', 'LIBRAIRIE'][i]}FAKEZ`,
                `p-shop-${i}`,
              ),
            ),
          ]),
        )
        await tx.insert(schema.notificationSettingsTable).values({
          kind: 'month_end_below_threshold',
          enabled: true,
          channel: 'push',
          thresholdCents: 5_000_000,
        })

        // The user's own requests: their texts move under their key, the
        // detection reads the labels and keeps each row's item.
        const cookie = cookieOf(await login())
        await call('GET', '/api/transactions', { cookie })
        expect((await keysOf(tx, owner.id)).movedAt).not.toBeNull()
        const detect = await call('POST', '/api/recurring/detect', { cookie })
        expect(detect.statusCode, detect.body).toBe(200)
        const [item] = await tx
          .select({ id: schema.recurringItemsTable.id })
          .from(schema.recurringItemsTable)
        const confirm = await call('POST', '/api/recurring/confirm', {
          cookie,
          payload: { ids: [item.id] },
        })
        expect(confirm.statusCode, confirm.body).toBe(200)
        expect(
          await tx
            .select({ id: schema.seriesRowsTable.id })
            .from(schema.seriesRowsTable),
        ).toHaveLength(6)
        const [label] = await tx.execute<{ raw_label: string }>(
          sql`select raw_label from transactions limit 1`,
        )
        expect(label.raw_label).toMatch(/^ut:v1:/)

        // The user away: the job tells both, without a label.
        const now = new Date()
        expect(await alertsTold(owner, now)).toEqual([
          'month_end_below_threshold: Fin de mois : sous ton seuil',
          'price_changed: Un abonnement a changé de prix',
        ])
        expect(await alertsTold(owner, now)).toEqual([])

        // With the answers of the forecast's and the subscription's pages.
        const page = await call(
          'GET',
          '/api/forecast?threshold=5000000',
          { cookie },
        )
        expect(page.statusCode, page.body).toBe(200)
        const inJob = <T>(fn: () => Promise<T>) =>
          app.get(DatabaseService).asOwner(owner.id, fn)
        const forecast = await inJob(() =>
          app.get(ForecastService).forecast({ thresholdCents: 5_000_000 }, now),
        )
        expect(forecast.estimate?.dailyCents).toBeGreaterThan(0)
        expect(forecast.belowThreshold).not.toBeNull()
        expect(withoutNames(forecast)).toEqual(withoutNames(page.json()))

        const shown = await call('GET', '/api/recurring?status=confirmed', {
          cookie,
        })
        expect(shown.statusCode, shown.body).toBe(200)
        const stored = await inJob(() =>
          app.get(RecurringService).list('confirmed', today),
        )
        expect(stored[0]).toMatchObject({
          priceChangedOn: yesterday,
          priceChangeCents: 200,
          name: '',
        })
        expect(withoutNames(stored)).toEqual(withoutNames(shown.json()))

        // Without the rows kept, the job would count the subscription's
        // charges in the day-to-day spending.
        await tx.delete(schema.seriesRowsTable)
        const blind = await inJob(() =>
          app.get(ForecastService).forecast({ thresholdCents: 5_000_000 }, now),
        )
        expect(blind.estimate!.dailyCents).toBeGreaterThan(
          forecast.estimate!.dailyCents,
        )
      })
    })

    it('a job writes as before for a user not moved yet', async () => {
      await asOwner(async (owner) => {
        await subscription(owner)
        expect(await app.get(ExpectedChargesJob).run(DECEMBER_6)).toBe(1)
        const [row] = await expectedLabels(owner.tx)
        expect(row.raw_label).toBe(NAME)
        expect(await keysOf(owner.tx, owner.id)).toBeUndefined()
      })
    })

    it('the database keeps a sealed text to the label and merchant of a moved user', async () => {
      await asOwner(async (owner) => {
        const cookies = await login()
        await call('GET', '/api/transactions', { cookie: cookieOf(cookies) })
        const refused = (error: unknown) =>
          String((error as { cause?: unknown }).cause ?? error)
        const sealed = 'us:v1:AAAA:BBBB:CCCC'
        await expect(
          owner.tx.transaction((sp) =>
            sp.execute(sql`insert into envelopes (name) values (${sealed})`),
          ),
        ).rejects.toSatisfy((error) =>
          /envelopes.name must be under the user's key/.test(refused(error)),
        )
        await expect(
          owner.tx.transaction((sp) =>
            sp.execute(sql`
            insert into transactions (account_id, booking_date, amount_cents,
              raw_label, note, kind, manual, dedupe_hash)
            values (${owner.accountId}, '2026-12-01', -100, ${sealed},
              ${sealed}, 'expense', true, 'manual:sealed-note')`),
          ),
        ).rejects.toSatisfy((error) =>
          /transactions.note must be under the user's key/.test(refused(error)),
        )
        await owner.tx.execute(sql`
        insert into transactions (account_id, booking_date, amount_cents,
          raw_label, merchant, kind, manual, dedupe_hash)
        values (${owner.accountId}, '2026-12-01', -100, ${sealed}, ${sealed},
          'expense', true, 'manual:sealed-label')`)
        expect((await keysOf(owner.tx, owner.id)).sealedAt).not.toBeNull()
      })
    })
  },
)
