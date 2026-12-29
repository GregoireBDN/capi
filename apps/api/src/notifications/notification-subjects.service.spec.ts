import '#/load-env'
import { BadRequestException } from '@nestjs/common'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import { notificationSettingsTable } from '#/database/schema'
import { asSpecOwner } from '#/database/testing/spec-owner'
import { NotificationSettingsService } from './notification-settings.service'
import { NotificationSubjectsService } from './notification-subjects.service'

/** The subjects' switches (#1645) against the test database, rolled back. */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')

describe.skipIf(!process.env.DATABASE_URL)(
  'NotificationSubjectsService',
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
      fn: (with_: {
        tx: Tx
        service: NotificationSettingsService
        subjects: NotificationSubjectsService
      }) => Promise<void>,
    ) {
      await db
        .transaction(async (tx) => {
          await asSpecOwner(tx)
          const database = DatabaseService.within(tx)
          const service = new NotificationSettingsService(database)
          const subjects = new NotificationSubjectsService(database, service)
          await fn({ tx, service, subjects })
          throw ROLLBACK
        })
        .catch((error: unknown) => {
          if (error !== ROLLBACK) throw error
        })
    }

    it('switches a whole subject off, then back as it was (#1645)', async () => {
      await inRollback(async ({ tx, service, subjects }) => {
        const on = async (family: string) =>
          (await service.read()).kinds
            .filter((k) => k.family === family && k.enabled)
            .map((k) => k.kind)
        await subjects.changeKind({
          kind: 'budget_almost_reached',
          enabled: true,
          channel: 'email',
          thresholdPercent: 90,
        })
        await subjects.changeKind({
          kind: 'budget_over',
          enabled: false,
          channel: 'push',
        })
        const before = await on('budget')
        const others = await on('reminders')
        expect(before).toContain('budget_almost_reached')

        const off = await subjects.switchFamily('budget', false)
        expect(
          off.kinds.filter((k) => k.family === 'budget' && k.enabled),
        ).toEqual([])
        expect(await on('reminders')).toEqual(others)
        // Changing where they go keeps the subject's choices.
        await subjects.setChannel('both')

        const back = await subjects.switchFamily('budget', true)
        expect(await on('budget')).toEqual(before)
        expect(
          back.kinds.find((k) => k.kind === 'budget_almost_reached'),
        ).toMatchObject({ thresholdPercent: 90, channel: 'both' })
        // The database never keeps one paused and on at once.
        await expect(
          tx.transaction((sp) =>
            sp.update(notificationSettingsTable).set({ paused: true }),
          ),
        ).rejects.toThrow()
      })
    })

    it('forgets what a subject had once the user picks one by hand', async () => {
      await inRollback(async ({ subjects }) => {
        await subjects.switchFamily('budget', false)
        await subjects.changeKind({
          kind: 'envelope_filled',
          enabled: true,
          channel: 'push',
        })
        await subjects.switchFamily('budget', false)
        const { kinds } = await subjects.switchFamily('budget', true)
        expect(
          kinds
            .filter((k) => k.family === 'budget' && k.enabled)
            .map((k) => k.kind),
        ).toEqual(['envelope_filled'])
      })
    })

    it('starts a subject with nothing on by its defaults, or all of it', async () => {
      await inRollback(async ({ subjects }) => {
        // All are off by default: the switch turns every one on.
        const { kinds } = await subjects.switchFamily('investments', true)
        expect(
          kinds.filter((k) => k.family === 'investments').map((k) => k.enabled),
        ).toEqual([true, true, true])
        await subjects.changeKind({
          kind: 'price_changed',
          enabled: false,
          channel: 'push',
        })
        await subjects.changeKind({
          kind: 'prepaid_renewal',
          enabled: false,
          channel: 'push',
        })
        const again = await subjects.switchFamily('subscriptions', true)
        expect(
          again.kinds
            .filter((k) => k.family === 'subscriptions' && k.enabled)
            .map((k) => k.kind),
        ).toEqual(['price_changed', 'prepaid_renewal'])
      })
    })

    it('sets one way for all, never touching security', async () => {
      await inRollback(async ({ service, subjects }) => {
        const locked = (await service.read()).kinds.filter((k) => k.locked)
        const { kinds } = await subjects.setChannel('push')
        for (const kind of kinds.filter((k) => !k.locked))
          expect(kind.channel).toBe('push')
        expect(kinds.filter((k) => k.locked)).toEqual(locked)
        await expect(
          subjects.switchFamily('security', false),
        ).rejects.toBeInstanceOf(BadRequestException)
      })
    })
  },
)
