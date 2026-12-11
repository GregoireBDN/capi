import { asSpecOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { NotFoundException } from '@nestjs/common'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AccountsService } from '#/accounts/accounts.service'
import * as schema from '#/database/schema'
import { EnvelopesService } from '#/envelopes/envelopes.service'
import { InvestmentsService } from '#/investments/investments.service'
import { SavingsService } from '#/savings/savings.service'
import { ReservesService } from './reserves.service'

/** Synthetic data only; every test is rolled back. */

type Db = PostgresJsDatabase<typeof schema>
const ROLLBACK = Symbol('rollback')

describe.skipIf(!process.env.DATABASE_URL)('ReservesService (database)', () => {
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
    fn: (f: {
      reserves: ReservesService
      envelopes: EnvelopesService
      savings: SavingsService
      accounts: AccountsService
    }) => Promise<void>,
  ) {
    await db
      .transaction(async (tx) => {
        await asSpecOwner(tx)
        const database = { db: tx } as never
        const accounts = new AccountsService(database)
        const envelopes = new EnvelopesService(database, accounts)
        const savings = new SavingsService(
          database,
          accounts,
          new InvestmentsService(database, accounts),
        )
        const reserves = new ReservesService(database, envelopes, savings)
        await fn({ reserves, envelopes, savings, accounts })
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  it('fills the reserves at the target pace, the cushion first, no target last', async () => {
    await inRollback(async ({ reserves, envelopes, savings }) => {
      const open = await envelopes.create({ name: 'Imprévus test' })
      const trip = await envelopes.create({
        name: 'Voyage test',
        targetCents: 600_00,
        dueDate: '2027-02-28',
      })
      const cushion = await envelopes.create({
        name: 'Matelas test',
        targetCents: 900_00,
      })
      await savings.setTarget(300_00)

      let plan = await reserves.setCushion(cushion.id)
      expect(plan.monthlyCents).toBe(300_00)
      expect(plan.monthlyIsTarget).toBe(true)
      expect(plan.cushionEnvelopeId).toBe(cushion.id)
      expect(
        plan.reserves.map((r) => [
          r.envelopeId,
          r.rank,
          r.monthsToFull,
          r.late,
        ]),
      ).toEqual([
        [cushion.id, 1, 3, false],
        [trip.id, 2, 5, true],
        [open.id, 3, null, false],
      ])

      plan = await reserves.setOrder([trip.id, cushion.id])
      expect(plan.reserves.map((r) => [r.envelopeId, r.monthsToFull])).toEqual([
        [trip.id, 2],
        [cushion.id, 5],
        [open.id, null],
      ])
      expect(plan.reserves[0].late).toBe(false)
    })
  })

  it('pays a reserve its own share before the waterfall, and takes it away', async () => {
    await inRollback(async ({ reserves, envelopes, savings }) => {
      const first = await envelopes.create({
        name: 'Premier test',
        targetCents: 900_00,
      })
      const second = await envelopes.create({
        name: 'Second test',
        targetCents: 300_00,
      })
      await savings.setTarget(300_00)
      await reserves.setOrder([first.id, second.id])

      let plan = await reserves.setAllocation(second.id, 100_00)
      expect(plan.allocatedCents).toBe(100_00)
      expect(
        plan.reserves.map((r) => [r.monthlyCents, r.monthsToFull]),
      ).toEqual([
        [null, 4],
        [100_00, 3],
      ])
      expect(plan.history).toHaveLength(12)
      expect(plan.streak).toBe(0)

      plan = await reserves.setAllocation(second.id, null)
      expect(plan.allocatedCents).toBe(0)
      expect(plan.reserves.map((r) => r.monthsToFull)).toEqual([3, 4])
    })
  })

  it('refuses an archived or unknown envelope with a 404', async () => {
    await inRollback(async ({ reserves, envelopes }) => {
      const old = await envelopes.create({ name: 'Ancienne test' })
      await envelopes.update(old.id, { archived: true })
      await expect(reserves.setCushion(old.id)).rejects.toBeInstanceOf(
        NotFoundException,
      )
      await expect(
        reserves.setOrder([crypto.randomUUID()]),
      ).rejects.toBeInstanceOf(NotFoundException)
      await expect(
        reserves.setAllocation(old.id, 100_00),
      ).rejects.toBeInstanceOf(NotFoundException)
    })
  })

  it('leaves balances and net worth untouched', async () => {
    await inRollback(async ({ reserves, envelopes, accounts }) => {
      const before = await accounts.list({})
      const e = await envelopes.create({ name: 'Test', targetCents: 100_00 })
      await reserves.setCushion(e.id)
      await reserves.setOrder([e.id])
      expect(await accounts.list({})).toEqual(before)
    })
  })
})
