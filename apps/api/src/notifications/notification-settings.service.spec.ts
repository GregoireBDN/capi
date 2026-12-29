import '#/load-env'
import { BadRequestException } from '@nestjs/common'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { DatabaseService } from '#/database/database.service'
import { setOwner } from '#/database/owner-scope'
import * as schema from '#/database/schema'
import {
  accountsTable,
  categoriesTable,
  notificationAlertsTable,
  notificationPreferencesTable,
  notificationScopesTable,
  notificationSettingsTable,
  usersTable,
} from '#/database/schema'
import { asSpecOwner } from '#/database/testing/spec-owner'
import {
  EVERY_DAY,
  NOTIFICATION_FAMILIES,
  NOTIFICATION_KINDS,
} from './notification-kinds'
import { NotificationSettingsService } from './notification-settings.service'
import { acceptedTerms } from '#/user/user.schema'

/**
 * Réglages › Notifications (#722) against the test database, each test in
 * a rolled-back transaction, with the real catalogue. Synthetic data only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')

describe('the catalogue', () => {
  it('has the 29 notifications chosen on 2026-12-04, the gift card one (#941) and the bank consent (#1315), each in a family', () => {
    const kinds = Object.entries(NOTIFICATION_KINDS)
    expect(kinds).toHaveLength(31)
    for (const [kind, definition] of kinds) {
      expect(kind).toMatch(/^[a-z][a-z0-9_]{0,39}$/)
      expect(NOTIFICATION_FAMILIES).toContain(definition.family)
      // Security is locked by its name: the database knows no catalogue.
      expect(kind.startsWith('security_')).toBe(
        definition.family === 'security',
      )
    }
  })
})

describe.skipIf(!process.env.DATABASE_URL)(
  'NotificationSettingsService',
  () => {
    let client: postgres.Sql
    let db: Db

    beforeAll(() => {
      client = postgres(process.env.DATABASE_URL!, { max: 1 })
      db = drizzle(client, { schema })
    })

    afterAll(async () => {
      await client.end()
    })

    async function inRollback(
      fn: (tx: Tx, service: NotificationSettingsService) => Promise<void>,
    ) {
      await db
        .transaction(async (tx) => {
          await asSpecOwner(tx)
          await fn(
            tx,
            new NotificationSettingsService(DatabaseService.within(tx)),
          )
          throw ROLLBACK
        })
        .catch((error: unknown) => {
          if (error !== ROLLBACK) throw error
        })
    }

    async function refused(tx: Tx, write: (sp: Tx) => Promise<unknown>) {
      await expect(tx.transaction(async (sp) => write(sp))).rejects.toThrow()
    }

    it('shows every notification with its defaults when nothing is chosen', async () => {
      await inRollback(async (_tx, service) => {
        const settings = await service.read()
        expect(settings).toMatchObject({
          quietHoursEnabled: true,
          quietStartMinute: 22 * 60,
          quietEndMinute: 8 * 60,
          digestEnabled: false,
          digestMinute: 19 * 60,
        })
        expect(settings.kinds.map((k) => k.kind)).toEqual(
          Object.keys(NOTIFICATION_KINDS),
        )
        const byKind = new Map(settings.kinds.map((k) => [k.kind, k]))
        expect(byKind.get('note_my_day')).toEqual({
          kind: 'note_my_day',
          family: 'reminders',
          live: true,
          locked: false,
          enabled: true,
          channel: 'push',
          reminder: true,
          remindAtMinute: 21 * 60,
          remindDays: EVERY_DAY,
          onlyIfNothingNoted: true,
          remindDayOfMonth: null,
          staleAfterDays: null,
          minCount: null,
          thresholdPercent: null,
          thresholdCents: null,
          delayDays: null,
          scope: null,
          scopeIds: [],
        })
        // #724: each « À faire » reminder's own option.
        expect(byKind.get('close_month')).toMatchObject({
          enabled: true,
          remindAtMinute: 10 * 60,
          remindDayOfMonth: 3,
        })
        expect(byKind.get('statement_to_import')).toMatchObject({
          enabled: true,
          staleAfterDays: 7,
          remindDayOfMonth: null,
        })
        expect(byKind.get('to_review')).toMatchObject({
          enabled: false,
          reminder: false,
          minCount: 1,
        })
        expect(byKind.get('budget_almost_reached')).toMatchObject({
          enabled: false,
          reminder: false,
          remindAtMinute: null,
          onlyIfNothingNoted: null,
        })
        expect(byKind.get('security_new_sign_in')).toMatchObject({
          locked: true,
          enabled: true,
          channel: 'both',
        })
      })
    })

    it('keeps a choice, and a reminder’s time and days', async () => {
      await inRollback(async (_tx, service) => {
        await service.updateKind({
          kind: 'note_my_day',
          enabled: true,
          channel: 'email',
          remindAtMinute: 20 * 60 + 30,
          remindDays: 0b0011111,
        })
        // A later switch keeps the time and days.
        await service.updateKind({
          kind: 'note_my_day',
          enabled: false,
          channel: 'email',
        })
        const note = (await service.read()).kinds.find(
          (k) => k.kind === 'note_my_day',
        )
        expect(note).toMatchObject({
          enabled: false,
          channel: 'email',
          remindAtMinute: 20 * 60 + 30,
          remindDays: 0b0011111,
        })
      })
    })

    it('keeps « seulement si je n’ai rien noté », for « Noter ma journée » only (#723)', async () => {
      await inRollback(async (tx, service) => {
        await service.updateKind({
          kind: 'note_my_day',
          enabled: true,
          channel: 'push',
          onlyIfNothingNoted: false,
        })
        // A later change without the option keeps it.
        await service.updateKind({
          kind: 'note_my_day',
          enabled: true,
          channel: 'both',
        })
        expect(
          (await service.read()).kinds.find((k) => k.kind === 'note_my_day'),
        ).toMatchObject({ channel: 'both', onlyIfNothingNoted: false })
        await expect(
          service.updateKind({
            kind: 'statement_to_import',
            enabled: true,
            channel: 'push',
            onlyIfNothingNoted: true,
          }),
        ).rejects.toThrow(BadRequestException)
        // The database refuses it on another kind.
        await refused(tx, (sp) =>
          sp.insert(notificationSettingsTable).values({
            kind: 'statement_to_import',
            enabled: true,
            channel: 'push',
            onlyIfNothingNoted: true,
          }),
        )
      })
    })

    it('refuses to turn security off or push only, and a time on a non-reminder', async () => {
      await inRollback(async (_tx, service) => {
        await expect(
          service.updateKind({
            kind: 'security_new_sign_in',
            enabled: false,
            channel: 'both',
          }),
        ).rejects.toThrow(BadRequestException)
        await expect(
          service.updateKind({
            kind: 'security_new_sign_in',
            enabled: true,
            channel: 'push',
          }),
        ).rejects.toThrow(BadRequestException)
        await expect(
          service.updateKind({
            kind: 'budget_over',
            enabled: true,
            channel: 'push',
            remindAtMinute: 600,
          }),
        ).rejects.toThrow(BadRequestException)
        await expect(
          service.updateKind({
            kind: 'not_a_kind',
            enabled: true,
            channel: 'push',
          }),
        ).rejects.toThrow(BadRequestException)
        // Email only is fine.
        await service.updateKind({
          kind: 'security_new_sign_in',
          enabled: true,
          channel: 'email',
        })
      })
    })

    it('keeps each #725 option for its own kind, and its categories or accounts', async () => {
      await inRollback(async (tx, service) => {
        const [food, salary] = await tx
          .insert(categoriesTable)
          .values([
            { name: 'Courses fictives', slug: 'courses-725', kind: 'expense' },
            { name: 'Salaire fictif', slug: 'salaire-725', kind: 'income' },
          ])
          .returning({ id: categoriesTable.id })
        const [checking, pea] = await tx
          .insert(accountsTable)
          .values([
            { name: 'Compte fictif', type: 'checking' },
            { name: 'PEA fictif', type: 'brokerage' },
          ])
          .returning({ id: accountsTable.id })
        const kind = (k: string) =>
          service.read().then((s) => s.kinds.find((x) => x.kind === k)!)
        expect(await kind('budget_almost_reached')).toMatchObject({
          thresholdPercent: 80,
          scope: 'categories',
          scopeIds: [],
        })
        expect(await kind('envelope_due')).toMatchObject({ delayDays: 15 })
        expect(await kind('expected_not_arrived')).toMatchObject({
          delayDays: 5,
        })
        expect(await kind('month_end_below_threshold')).toMatchObject({
          thresholdCents: 0,
          scope: 'accounts',
        })
        await service.updateKind({
          kind: 'budget_almost_reached',
          enabled: true,
          channel: 'push',
          thresholdPercent: 90,
          scopeIds: [food.id],
        })
        await service.updateKind({
          kind: 'month_end_below_threshold',
          enabled: true,
          channel: 'push',
          thresholdCents: -20_000,
          scopeIds: [checking.id],
        })
        await service.updateKind({
          kind: 'expected_not_arrived',
          enabled: true,
          channel: 'push',
          delayDays: 10,
        })
        // A later switch keeps the options.
        await service.updateKind({
          kind: 'budget_almost_reached',
          enabled: false,
          channel: 'push',
        })
        expect(await kind('budget_almost_reached')).toMatchObject({
          enabled: false,
          thresholdPercent: 90,
          scopeIds: [food.id],
        })
        expect(await kind('month_end_below_threshold')).toMatchObject({
          thresholdCents: -20_000,
          scopeIds: [checking.id],
        })
        expect(await kind('expected_not_arrived')).toMatchObject({
          delayDays: 10,
        })
        // Empty: all of them again.
        await service.updateKind({
          kind: 'budget_almost_reached',
          enabled: true,
          channel: 'push',
          scopeIds: [],
        })
        expect((await kind('budget_almost_reached')).scopeIds).toEqual([])
        const bad = [
          { kind: 'budget_over', thresholdPercent: 70 },
          { kind: 'budget_over', scopeIds: [food.id] },
          { kind: 'envelope_due', delayDays: 5 },
          { kind: 'expected_not_arrived', delayDays: 15 },
          { kind: 'budget_almost_reached', thresholdCents: 0 },
          // An income category, an investment account: not watched.
          { kind: 'budget_almost_reached', scopeIds: [salary.id] },
          { kind: 'month_end_below_threshold', scopeIds: [pea.id] },
        ]
        for (const options of bad) {
          await expect(
            service.updateKind({ enabled: true, channel: 'push', ...options }),
          ).rejects.toThrow(BadRequestException)
        }
      })
    })

    it('the database keeps each #725 option and scope to its kind', async () => {
      await inRollback(async (tx) => {
        const [food] = await tx
          .insert(categoriesTable)
          .values({
            name: 'Courses fictives',
            slug: 'courses-725',
            kind: 'expense',
          })
          .returning({ id: categoriesTable.id })
        const [checking] = await tx
          .insert(accountsTable)
          .values({ name: 'Compte fictif', type: 'checking' })
          .returning({ id: accountsTable.id })
        const base = { enabled: true, channel: 'push' as const }
        await refused(tx, (sp) =>
          sp
            .insert(notificationSettingsTable)
            .values({ ...base, kind: 'budget_over', thresholdPercent: 80 }),
        )
        await refused(tx, (sp) =>
          sp.insert(notificationSettingsTable).values({
            ...base,
            kind: 'budget_almost_reached',
            thresholdPercent: 100,
          }),
        )
        // The slider's range (#910) stays inside the database's.
        await refused(tx, (sp) =>
          sp.insert(notificationSettingsTable).values({
            ...base,
            kind: 'budget_almost_reached',
            thresholdPercent: 49,
          }),
        )
        await refused(tx, (sp) =>
          sp
            .insert(notificationSettingsTable)
            .values({ ...base, kind: 'budget_over', thresholdCents: 0 }),
        )
        await refused(tx, (sp) =>
          sp.insert(notificationSettingsTable).values({
            ...base,
            kind: 'month_end_below_threshold',
            thresholdCents: 100_000_000_001,
          }),
        )
        await refused(tx, (sp) =>
          sp
            .insert(notificationSettingsTable)
            .values({ ...base, kind: 'price_changed', delayDays: 5 }),
        )
        await refused(tx, (sp) =>
          sp
            .insert(notificationSettingsTable)
            .values({ ...base, kind: 'envelope_due', delayDays: 0 }),
        )
        // A scope names one category or one account, for its own kind.
        await refused(tx, (sp) =>
          sp.insert(notificationScopesTable).values({
            kind: 'budget_almost_reached',
            categoryId: food.id,
            accountId: checking.id,
          }),
        )
        await refused(tx, (sp) =>
          sp
            .insert(notificationScopesTable)
            .values({ kind: 'budget_almost_reached' }),
        )
        await refused(tx, (sp) =>
          sp
            .insert(notificationScopesTable)
            .values({ kind: 'budget_over', categoryId: food.id }),
        )
        await refused(tx, (sp) =>
          sp.insert(notificationScopesTable).values({
            kind: 'budget_almost_reached',
            accountId: checking.id,
          }),
        )
        await tx.insert(notificationScopesTable).values({
          kind: 'budget_almost_reached',
          categoryId: food.id,
        })
        // An alert's subject is ids and dates, never an amount or a label.
        await refused(tx, (sp) =>
          sp
            .insert(notificationAlertsTable)
            .values({ kind: 'budget_over', subject: 'Courses 12,50' }),
        )
        await tx
          .insert(notificationAlertsTable)
          .values({ kind: 'budget_over', subject: `2026-12:${food.id}` })
        await refused(tx, (sp) =>
          sp
            .insert(notificationAlertsTable)
            .values({ kind: 'budget_over', subject: `2026-12:${food.id}` }),
        )
      })
    })

    it('never points a scope at another user’s category', async () => {
      await inRollback(async (tx) => {
        const owner = await asSpecOwner(tx)
        const [friend] = await tx
          .insert(usersTable)
          .values({
            ...acceptedTerms(),
            email: 'ami-725@capi.test',
            name: 'Ami fictif',
          })
          .returning({ id: usersTable.id })
        await setOwner(tx, friend.id)
        const [theirs] = await tx
          .insert(categoriesTable)
          .values({
            name: 'Courses fictives',
            slug: 'courses-725',
            kind: 'expense',
          })
          .returning({ id: categoriesTable.id })
        await setOwner(tx, owner)
        await refused(tx, (sp) =>
          sp.insert(notificationScopesTable).values({
            kind: 'budget_almost_reached',
            categoryId: theirs.id,
          }),
        )
      })
    })

    it('the database keeps security on, at least by email', async () => {
      await inRollback(async (tx) => {
        await refused(tx, (sp) =>
          sp.insert(notificationSettingsTable).values({
            kind: 'security_token_created',
            enabled: false,
            channel: 'email',
          }),
        )
        await refused(tx, (sp) =>
          sp.insert(notificationSettingsTable).values({
            kind: 'security_token_created',
            enabled: true,
            channel: 'push',
          }),
        )
        await tx.insert(notificationSettingsTable).values({
          kind: 'security_token_created',
          enabled: true,
          channel: 'email',
        })
      })
    })

    it('switches a whole subject off, then back as it was (#1645)', async () => {
      await inRollback(async (tx, service) => {
        const on = async (family: string) =>
          (await service.read()).kinds
            .filter((k) => k.family === family && k.enabled)
            .map((k) => k.kind)
        await service.updateKind({
          kind: 'budget_almost_reached',
          enabled: true,
          channel: 'email',
          thresholdPercent: 90,
        })
        await service.updateKind({
          kind: 'budget_over',
          enabled: false,
          channel: 'push',
        })
        const before = await on('budget')
        const others = await on('reminders')
        expect(before).toContain('budget_almost_reached')

        const off = await service.switchFamily('budget', false)
        expect(
          off.kinds.filter((k) => k.family === 'budget' && k.enabled),
        ).toEqual([])
        expect(await on('reminders')).toEqual(others)
        // Changing where they go keeps the subject's choices.
        await service.setChannel('both')

        const back = await service.switchFamily('budget', true)
        expect(await on('budget')).toEqual(before)
        expect(
          back.kinds.find((k) => k.kind === 'budget_almost_reached'),
        ).toMatchObject({ thresholdPercent: 90, channel: 'both' })
        await refused(tx, (sp) =>
          sp.update(notificationSettingsTable).set({ paused: true }),
        )
      })
    })

    it('forgets what a subject had once the user picks one by hand', async () => {
      await inRollback(async (_tx, service) => {
        await service.switchFamily('budget', false)
        await service.updateKind({
          kind: 'envelope_filled',
          enabled: true,
          channel: 'push',
        })
        await service.switchFamily('budget', false)
        const { kinds } = await service.switchFamily('budget', true)
        expect(
          kinds
            .filter((k) => k.family === 'budget' && k.enabled)
            .map((k) => k.kind),
        ).toEqual(['envelope_filled'])
      })
    })

    it('starts a subject with nothing on by its defaults, or all of it', async () => {
      await inRollback(async (_tx, service) => {
        // Both are off by default: the switch turns the two on.
        const { kinds } = await service.switchFamily('investments', true)
        expect(
          kinds.filter((k) => k.family === 'investments').map((k) => k.enabled),
        ).toEqual([true, true])
        await service.updateKind({
          kind: 'price_changed',
          enabled: false,
          channel: 'push',
        })
        await service.updateKind({
          kind: 'prepaid_renewal',
          enabled: false,
          channel: 'push',
        })
        const again = await service.switchFamily('subscriptions', true)
        expect(
          again.kinds
            .filter((k) => k.family === 'subscriptions' && k.enabled)
            .map((k) => k.kind),
        ).toEqual(['price_changed', 'prepaid_renewal'])
      })
    })

    it('sets one way for all, never touching security', async () => {
      await inRollback(async (_tx, service) => {
        const locked = (await service.read()).kinds.filter((k) => k.locked)
        const { kinds } = await service.setChannel('push')
        for (const kind of kinds.filter((k) => !k.locked))
          expect(kind.channel).toBe('push')
        expect(kinds.filter((k) => k.locked)).toEqual(locked)
        await expect(
          service.switchFamily('security', false),
        ).rejects.toBeInstanceOf(BadRequestException)
      })
    })

    it('keeps quiet hours and the digest, refuses an empty range', async () => {
      await inRollback(async (_tx, service) => {
        const preferences = {
          quietHoursEnabled: false,
          quietStartMinute: 23 * 60,
          quietEndMinute: 7 * 60,
          digestEnabled: true,
          digestMinute: 18 * 60,
        }
        await service.updatePreferences(preferences)
        await service.updatePreferences({ ...preferences, digestMinute: 600 })
        expect(await service.read()).toMatchObject({
          ...preferences,
          digestMinute: 600,
        })
        await expect(
          service.updatePreferences({
            ...preferences,
            quietEndMinute: 23 * 60,
          }),
        ).rejects.toThrow(BadRequestException)
      })
    })

    it('stops a notification by email from its link, never security', async () => {
      await inRollback(async (_tx, service) => {
        // Both: it stays on the phone.
        expect(await service.stopEmail('repayment_requested')).toEqual({
          stillOnPhone: true,
        })
        const kind = (k: string) =>
          service.read().then((s) => s.kinds.find((x) => x.kind === k)!)
        expect(await kind('repayment_requested')).toMatchObject({
          enabled: true,
          channel: 'push',
        })
        // Email only: turned off.
        await service.updateKind({
          kind: 'budget_over',
          enabled: true,
          channel: 'email',
        })
        expect(await service.stopEmail('budget_over')).toEqual({
          stillOnPhone: false,
        })
        expect(await kind('budget_over')).toMatchObject({ enabled: false })
        // Already off by email: nothing changes.
        expect(await service.stopEmail('budget_over')).toEqual({
          stillOnPhone: false,
        })
        await expect(service.stopEmail('security_new_sign_in')).rejects.toThrow(
          BadRequestException,
        )
        await expect(service.stopEmail('nope')).rejects.toThrow(
          BadRequestException,
        )
      })
    })

    it('never reads or changes another user’s choices', async () => {
      await inRollback(async (tx, service) => {
        const owner = await asSpecOwner(tx)
        const [friend] = await tx
          .insert(usersTable)
          .values({
            ...acceptedTerms(),
            email: 'ami@capi.test',
            name: 'Ami fictif',
          })
          .returning({ id: usersTable.id })
        await setOwner(tx, friend.id)
        await service.updateKind({
          kind: 'budget_over',
          enabled: false,
          channel: 'email',
        })
        await tx.insert(notificationPreferencesTable).values({
          digestEnabled: true,
        })
        await setOwner(tx, owner)
        const mine = await service.read()
        expect(mine.digestEnabled).toBe(false)
        expect(mine.kinds.find((k) => k.kind === 'budget_over')).toMatchObject({
          enabled: true,
          channel: 'push',
        })
        // The owner's own choice is a row of their own.
        await service.updateKind({
          kind: 'budget_over',
          enabled: true,
          channel: 'both',
        })
        await setOwner(tx, friend.id)
        expect(
          (await service.read()).kinds.find((k) => k.kind === 'budget_over'),
        ).toMatchObject({ enabled: false, channel: 'email' })
      })
    })
  },
)
