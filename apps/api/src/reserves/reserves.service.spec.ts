import { asSpecOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { NotFoundException } from '@nestjs/common'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AccountsService } from '#/accounts'
import { parisMonth, shiftMonth } from '#/common/calendar'
import * as schema from '#/database/schema'
import { EnvelopesService } from '#/envelopes'
import { InvestmentsService } from '#/investments/investments.service'
import { SavingsService } from '#/savings'
import { ReservesService } from './reserves.service'

/** A new envelope as the API answers with it: the command, then the read (#976). */
async function created(
  envelopes: EnvelopesService,
  ...args: Parameters<EnvelopesService['create']>
) {
  return envelopes.detail(await envelopes.create(...args), args[1])
}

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
      const open = await created(envelopes, { name: 'Imprévus test' })
      // Undated: a dated reserve takes its own pace by default (#1075).
      const trip = await created(envelopes, {
        name: 'Voyage test',
        targetCents: 600_00,
      })
      const cushion = await created(envelopes, {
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
        [trip.id, 2, 5, false],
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
      const first = await created(envelopes, {
        name: 'Premier test',
        targetCents: 900_00,
      })
      const second = await created(envelopes, {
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

  it('gives a dated reserve the pace it needs by default, the rest to the others (#1075)', async () => {
    await inRollback(async ({ reserves, envelopes, savings }) => {
      const cushion = await created(envelopes, {
        name: 'Matelas test',
        targetCents: 9_000_00,
      })
      const due = shiftMonth(parisMonth(new Date()), 3)
      const trip = await created(envelopes, {
        name: 'Voyage test',
        targetCents: 600_00,
        dueDate: `${due}-15`,
      })
      await savings.setTarget(900_00)

      let plan = await reserves.setCushion(cushion.id)
      expect(plan.monthlySource).toBe('target')
      expect(
        plan.reserves.map((r) => [
          r.envelopeId,
          r.monthlyCents,
          r.shareIsOwn,
          r.plannedCents,
          r.monthsToFull,
          r.late,
        ]),
      ).toEqual([
        [cushion.id, null, false, 700_00, 11, false],
        [trip.id, 200_00, false, 200_00, 3, false],
      ])

      // His own share wins over the default.
      plan = await reserves.setAllocation(trip.id, 100_00)
      expect(
        plan.reserves.map((r) => [
          r.monthlyCents,
          r.shareIsOwn,
          r.plannedCents,
        ]),
      ).toEqual([
        [null, false, 800_00],
        [100_00, true, 100_00],
      ])
      expect(plan.reserves[1].late).toBe(true)
    })
  })

  it('refuses an archived or unknown envelope with a 404', async () => {
    await inRollback(async ({ reserves, envelopes }) => {
      const old = await created(envelopes, { name: 'Ancienne test' })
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
      const e = await created(envelopes, { name: 'Test', targetCents: 100_00 })
      await reserves.setCushion(e.id)
      await reserves.setOrder([e.id])
      expect(await accounts.list({})).toEqual(before)
    })
  })
})
