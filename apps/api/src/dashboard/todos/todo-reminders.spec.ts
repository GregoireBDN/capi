import '#/load-env'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import {
  notificationPreferencesTable,
  notificationSettingsTable,
  pushSubscriptionsTable,
} from '#/database/schema'
import { switchEveryModuleOn } from '#/database/request-scope/module-switches'
import { asSpecOwner } from '#/database/testing/spec-owner'
import type { EmailService } from '#/email/email.service'
import { NotificationSettingsService } from '#/notifications/notification-settings.service'
import {
  isAppPath,
  isSafeNotificationText,
} from '#/notifications/notification-text'
import type {
  ReminderContext,
  ReminderOutcome,
} from '#/notifications/notification-hooks'
import { NotificationsService } from '#/notifications/notifications.service'
import type { PushSender } from '#/notifications/web-push.service'
import { webPushOnly } from '#/notifications/testing/web-push-only'
import {
  closeMonthReminder,
  frenchMonth,
  investmentValuesReminder,
  prepareBudgetReminder,
  repaymentsReminder,
  statementReminder,
  TODO_REMINDERS,
  TodoReminders,
  toReviewReminder,
} from './todo-reminders'
import type { Todo } from './todos'
import type { TodosService } from './todos.service'

/**
 * Reminders from « À faire » (#724): each kind's text and occurrence, then
 * against the test database with the real catalogue, a fake « À faire »
 * list, a fake push service and a fake mailer; every test rolled back.
 * Synthetic data only.
 */

const context = (extra: Partial<ReminderContext> = {}): ReminderContext => ({
  today: '2026-12-04',
  now: new Date('2026-12-04T09:00:00Z'),
  onlyIfNothingNoted: null,
  staleAfterDays: null,
  minCount: null,
  lastOccurrence: null,
  ...extra,
})

const message = (outcome: ReminderOutcome) =>
  outcome !== null && 'occurrence' in outcome ? outcome.message : outcome
const occurrence = (outcome: ReminderOutcome) =>
  outcome !== null && 'occurrence' in outcome ? outcome.occurrence : null

const IMPORT: Todo = { kind: 'import', dataUntil: '2026-11-20', ageDays: 14 }
const CLOSE: Todo = { kind: 'close', month: '2026-11', missing: 0 }
const BUDGET: Todo = { kind: 'budget', month: '2026-12' }
const review = (count: number): Todo => ({ kind: 'review', count })
const REPAYMENTS: Todo = {
  kind: 'repayment',
  count: 2,
  contactName: 'Contact fictif',
  amountCents: 123456,
}
const VALUES: Todo = { kind: 'values', count: 2 }
const EVERYTHING = [IMPORT, CLOSE, review(12), REPAYMENTS, VALUES]

describe('the texts', () => {
  it('never show an amount or a name, and open a page of the app', () => {
    const outcomes = [
      ...Object.values(TODO_REMINDERS).map((write) =>
        write(EVERYTHING, context()),
      ),
      prepareBudgetReminder([BUDGET]),
      closeMonthReminder([{ ...CLOSE, missing: 1 }]),
      statementReminder([{ kind: 'import', dataUntil: null, ageDays: null }], {
        staleAfterDays: 7,
      }),
    ]
    for (const outcome of outcomes) {
      const shown = message(outcome)
      if (shown === null) continue
      expect(isSafeNotificationText(shown.title)).toBe(true)
      expect(isSafeNotificationText(shown.body!)).toBe(true)
      expect(shown.body).not.toContain('Contact fictif')
      expect(shown.body).not.toMatch(/1\s?234/)
      expect(isAppPath(shown.url)).toBe(true)
    }
    expect(outcomes.map(message)).toMatchInlineSnapshot(`
      [
        {
          "body": "Dernier relevé au 20 novembre",
          "title": "Relevé à importer",
          "url": "/import",
        },
        {
          "body": "Clôturer novembre",
          "title": "Clôturer le mois",
          "url": "/month-review?month=2026-11",
        },
        null,
        {
          "body": "12 opérations à revoir",
          "title": "Opérations à revoir",
          "url": "/transactions?review=true&month=all",
        },
        {
          "body": "2 placements à mettre à jour",
          "title": "Valeurs des placements",
          "url": "/accounts",
        },
        {
          "body": "2 remboursements à lier",
          "title": "Remboursements à lier",
          "url": "/transactions?review=true&month=all",
        },
        {
          "body": "Préparer le budget de décembre",
          "title": "Préparer le budget",
          "url": "/budget",
        },
        {
          "body": "Clôturer novembre : un compte à mettre à jour avant",
          "title": "Clôturer le mois",
          "url": "/month-review?month=2026-11",
        },
        {
          "body": "Importe ton premier relevé",
          "title": "Relevé à importer",
          "url": "/import",
        },
      ]
    `)
  })

  it('name the month in French', () => {
    expect(frenchMonth('2026-02')).toBe('février')
  })
})

describe('when each goes, and about what', () => {
  it('« Relevé à importer »: after the chosen delay, once per statement gap', () => {
    expect(statementReminder([], context())).toBeNull()
    const outcome = statementReminder([IMPORT], context())
    expect(occurrence(outcome)).toBe('2026-11-20')
    // 14 days old: not yet with a delay of 14 or 30.
    expect(statementReminder([IMPORT], context({ staleAfterDays: 14 }))).toBe(
      null,
    )
    expect(
      message(
        statementReminder(
          [{ ...IMPORT, ageDays: 15 }],
          context({ staleAfterDays: 14 }),
        ),
      ),
    ).not.toBeNull()
  })

  it('« Clôturer le mois » and « Préparer le budget »: once per month', () => {
    expect(closeMonthReminder([BUDGET])).toBeNull()
    expect(occurrence(closeMonthReminder([CLOSE]))).toBe('2026-11')
    expect(prepareBudgetReminder([CLOSE])).toBeNull()
    expect(occurrence(prepareBudgetReminder([BUDGET]))).toBe('2026-12')
  })

  it('« Opérations à revoir »: from the threshold, only when the count grew', () => {
    const ten = context({ minCount: 10 })
    expect(message(toReviewReminder([review(5)], ten))).toBeNull()
    expect(occurrence(toReviewReminder([review(5)], ten))).toBe('5')
    expect(message(toReviewReminder([review(12)], ten))).not.toBeNull()
    // The same 12, or fewer: nothing.
    const after12 = context({ minCount: 10, lastOccurrence: '12' })
    expect(message(toReviewReminder([review(12)], after12))).toBeNull()
    expect(message(toReviewReminder([review(11)], after12))).toBeNull()
    expect(message(toReviewReminder([review(13)], after12))).not.toBeNull()
    // Emptied, the count goes back to 0, so the next ones go again.
    expect(occurrence(toReviewReminder([], after12))).toBe('0')
  })

  it('« Remboursements à lier »: when there are more than last time', () => {
    expect(message(repaymentsReminder([REPAYMENTS], context()))).not.toBeNull()
    expect(
      message(
        repaymentsReminder([REPAYMENTS], context({ lastOccurrence: '2' })),
      ),
    ).toBeNull()
    expect(occurrence(repaymentsReminder([], context()))).toBe('0')
  })

  it('« Valeurs des placements »: once a month', () => {
    expect(investmentValuesReminder([], context())).toBeNull()
    expect(occurrence(investmentValuesReminder([VALUES], context()))).toBe(
      '2026-12',
    )
  })
})

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')

// December 2026, Paris is UTC+1; Saturday 5, Thursday 3.
const at = (paris: string, day: number) =>
  new Date(`2026-12-${String(day).padStart(2, '0')}T${paris}:00+01:00`)

interface Context {
  tx: Tx
  service: NotificationsService
  settings: NotificationSettingsService
  pushes: Record<string, unknown>[]
  /** What « À faire » lists, changed by the test. */
  todos: Todo[]
}

describe.skipIf(!process.env.DATABASE_URL)('TodoReminders', () => {
  let client: postgres.Sql
  let db: Db

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })

  afterAll(async () => {
    await client.end()
  })

  async function inRollback(fn: (context: Context) => Promise<void>) {
    await db
      .transaction(async (tx) => {
        await asSpecOwner(tx)
        // Fresh users start with month close and sharing off (#980).
        await switchEveryModuleOn(tx)
        const database = DatabaseService.within(tx)
        const pushes: Context['pushes'] = []
        const sender: PushSender = async (_subscription, payload) => {
          pushes.push(JSON.parse(payload) as Record<string, unknown>)
          return { statusCode: 201 }
        }
        const mailer = {
          sendMail: async () => undefined,
        } as unknown as EmailService
        const service = new NotificationsService(
          database,
          webPushOnly(database, sender),
          mailer,
        )
        const state: Context = {
          tx,
          service,
          settings: new NotificationSettingsService(database),
          pushes,
          todos: [],
        }
        const todos = {
          forReminders: async (now: Date) => {
            expect(now).toBeInstanceOf(Date)
            return { today: '', todos: state.todos }
          },
        } as unknown as TodosService
        new TodoReminders(todos, service).onModuleInit()
        await tx.insert(pushSubscriptionsTable).values({
          endpoint: 'https://fcm.googleapis.com/fcm/send/iphone',
          p256dh: 'B'.repeat(87),
          auth: 'a'.repeat(22),
          deviceName: 'iphone',
        })
        await fn(state)
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  const titles = (pushes: Record<string, unknown>[]) =>
    pushes.map((push) => push.title)

  it('« Relevé à importer »: Saturday 10 h by default, once per statement gap', async () => {
    await inRollback(async (state) => {
      const { service, pushes } = state
      state.todos = [IMPORT]
      expect(await service.runReminders(at('10:00', 4))).toBe(0) // Friday
      expect(await service.runReminders(at('09:59', 5))).toBe(0)
      expect(await service.runReminders(at('10:00', 5))).toBe(1)
      expect(titles(pushes)).toEqual(['Relevé à importer'])
      // The next Saturday, the same gap: nothing.
      expect(await service.runReminders(at('10:00', 12))).toBe(0)
      // A statement imported, then old again: it goes.
      state.todos = [{ ...IMPORT, dataUntil: '2026-12-01', ageDays: 18 }]
      expect(await service.runReminders(at('10:00', 19))).toBe(1)
      // Imported: nothing in « À faire », nothing sent.
      state.todos = []
      expect(await service.runReminders(at('10:00', 26))).toBe(0)
    })
  })

  it('respects the setting: off, or a longer delay', async () => {
    await inRollback(async (state) => {
      const { service, settings, pushes } = state
      state.todos = [IMPORT]
      await settings.updateKind({
        kind: 'statement_to_import',
        enabled: true,
        channel: 'push',
        staleAfterDays: 30,
      })
      expect(await service.runReminders(at('10:00', 5))).toBe(0)
      await settings.updateKind({
        kind: 'statement_to_import',
        enabled: false,
        channel: 'push',
      })
      state.todos = [{ ...IMPORT, ageDays: 40 }]
      expect(await service.runReminders(at('10:00', 12))).toBe(0)
      expect(pushes).toHaveLength(0)
    })
  })

  it('« Clôturer le mois »: from the 3rd at 10 h by default, once per month', async () => {
    await inRollback(async (state) => {
      const { service, settings, pushes } = state
      state.todos = [CLOSE]
      expect(await service.runReminders(at('10:00', 2))).toBe(0)
      expect(await service.runReminders(at('10:00', 3))).toBe(1)
      expect(pushes[0]).toMatchObject({
        title: 'Clôturer le mois',
        body: 'Clôturer novembre',
        url: '/month-review?month=2026-11',
      })
      expect(await service.runReminders(at('10:00', 4))).toBe(0)

      // Another day of the month, chosen: from then on, if still to close.
      await settings.updateKind({
        kind: 'close_month',
        enabled: true,
        channel: 'push',
        remindDayOfMonth: 10,
      })
      const read = (await settings.read()).kinds.find(
        (kind) => kind.kind === 'close_month',
      )
      expect(read).toMatchObject({ remindDayOfMonth: 10, remindAtMinute: 600 })
      expect(pushes).toHaveLength(1)
    })
  })

  it('a monthly reminder catches up when « À faire » lists it later', async () => {
    await inRollback(async (state) => {
      const { service, settings } = state
      await settings.updateKind({
        kind: 'investment_values',
        enabled: true,
        channel: 'push',
      })
      expect(await service.runReminders(at('10:00', 1))).toBe(0)
      state.todos = [VALUES]
      expect(await service.runReminders(at('10:00', 7))).toBe(1)
      expect(await service.runReminders(at('10:00', 8))).toBe(0)
    })
  })

  it('« Préparer le budget »: off by default; on, once per month after the close', async () => {
    await inRollback(async (state) => {
      const { service, settings, pushes } = state
      state.todos = [BUDGET]
      expect(await service.runReminders(at('10:00', 4))).toBe(0)
      await settings.updateKind({
        kind: 'prepare_budget',
        enabled: true,
        channel: 'push',
      })
      expect(await service.runReminders(at('10:00', 5))).toBe(1)
      expect(await service.runReminders(at('10:00', 6))).toBe(0)
      expect(titles(pushes)).toEqual(['Préparer le budget'])
    })
  })

  it('« Opérations à revoir » and « Remboursements à lier »: at the digest’s time', async () => {
    await inRollback(async (state) => {
      const { tx, service, settings, pushes } = state
      state.todos = [review(3)]
      await settings.updateKind({
        kind: 'to_review',
        enabled: true,
        channel: 'push',
        minCount: 10,
      })
      expect(await service.runReminders(at('19:00', 4))).toBe(0)
      state.todos = [review(12), REPAYMENTS]
      await settings.updateKind({
        kind: 'repayments_to_link',
        enabled: true,
        channel: 'push',
      })
      await tx.insert(notificationPreferencesTable).values({
        quietHoursEnabled: true,
        quietStartMinute: 22 * 60,
        quietEndMinute: 8 * 60,
        digestEnabled: true,
        digestMinute: 18 * 60,
      })
      expect(await service.runReminders(at('17:59', 5))).toBe(0)
      expect(await service.runReminders(at('18:00', 5))).toBe(2)
      expect(titles(pushes)).toEqual([
        'Opérations à revoir',
        'Remboursements à lier',
      ])
      // The next day, the same counts: nothing.
      expect(await service.runReminders(at('18:00', 6))).toBe(0)
    })
  })

  it('a reminder the quiet hours drop goes another time', async () => {
    await inRollback(async (state) => {
      const { service, settings, pushes } = state
      state.todos = [IMPORT]
      // 23 h, in the default quiet hours (22 h–8 h): dropped, not remembered.
      await settings.updateKind({
        kind: 'statement_to_import',
        enabled: true,
        channel: 'push',
        remindAtMinute: 23 * 60,
      })
      expect(await service.runReminders(at('23:00', 5))).toBe(0)
      await settings.updateKind({
        kind: 'statement_to_import',
        enabled: true,
        channel: 'push',
        remindAtMinute: 12 * 60,
      })
      expect(await service.runReminders(at('12:00', 12))).toBe(1)
      expect(titles(pushes)).toEqual(['Relevé à importer'])
    })
  })

  it('refuses an option on a kind that has none', async () => {
    await inRollback(async ({ settings }) => {
      for (const option of [
        { kind: 'note_my_day', remindDayOfMonth: 3 },
        { kind: 'close_month', staleAfterDays: 7 },
        { kind: 'statement_to_import', minCount: 10 },
      ]) {
        await expect(
          settings.updateKind({ enabled: true, channel: 'push', ...option }),
        ).rejects.toThrow('No such option')
      }
    })
  })

  it('the database refuses an option out of range or on another kind', async () => {
    await inRollback(async ({ tx }) => {
      const row = { enabled: true, channel: 'push' as const }
      for (const [constraint, values] of [
        [
          'notification_settings_day_of_month',
          { kind: 'note_my_day', remindDayOfMonth: 3 },
        ],
        [
          'notification_settings_day_of_month',
          { kind: 'close_month', remindDayOfMonth: 29 },
        ],
        [
          'notification_settings_stale_after_days',
          { kind: 'statement_to_import', staleAfterDays: 3 },
        ],
        [
          'notification_settings_min_count',
          { kind: 'investment_values', minCount: 1 },
        ],
        [
          'notification_settings_last_occurrence',
          { kind: 'to_review', lastOccurrence: '' },
        ],
      ] as const) {
        await expect(
          tx.transaction(async (nested) => {
            await nested
              .insert(notificationSettingsTable)
              .values({ ...row, ...values })
          }),
        ).rejects.toMatchObject({ cause: { constraint_name: constraint } })
      }
    })
  })
})
