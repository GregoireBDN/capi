import '#/load-env'
import { ConflictException, NotFoundException } from '@nestjs/common'
import { eq, sql } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { setOwner } from '#/database/owner-scope'
import * as schema from '#/database/schema'
import {
  accountsTable,
  categoriesTable,
  contactsTable,
  importsTable,
  receivablesTable,
  sharedBudgetCategoriesTable,
  sharedBudgetLinesTable,
  sharedBudgetMonthsTable,
  sharedBudgetSpendingTable,
  sharedBudgetsTable,
  transactionsTable,
  usersTable,
} from '#/database/schema'
import { asSpecOwner, asTableOwner } from '#/database/testing/spec-owner'
import { asSpecRequest, giveSpecKeys } from '#/database/testing/spec-keys'
import { setUserTextEncryption } from '#/common/encryption/user-text'
import { LinkedService } from '#/owed/linked/linked.service'
import { SharedBudgetsService } from './shared-budgets.service'
import { acceptedTerms } from '#/user/user.schema'

/**
 * A budget shared by two linked users (#562), in one rolled-back
 * transaction: Alex and Sam each act in their own scope (`app.user_id`, as
 * the API sets it per request), as `capi_app`. Synthetic names, labels and
 * amounts only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const SAM_EMAIL = 'sam-budget@capi.test'
const MONTH = '2026-11'

interface Side {
  id: string
  shared: SharedBudgetsService
  linked: LinkedService
  act: () => Promise<void>
  /** This user's expense category named `name`. */
  category: (name: string) => Promise<string>
  /** A bank account with an import ending on `periodEnd`. */
  bank: (
    periodEnd: string,
  ) => Promise<
    (
      day: string,
      cents: number,
      categoryId: string,
      label?: string,
    ) => Promise<string>
  >
  /** A contact of this user's. */
  contact: (name: string) => Promise<string>
}

describe.skipIf(!process.env.DATABASE_URL)(
  'SharedBudgetsService (database)',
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

    async function withUsers(
      fn: (f: {
        tx: Tx
        alex: Side
        sam: Side
        link: () => Promise<{ samForAlex: string }>
      }) => Promise<void>,
    ) {
      await db
        .transaction(async (tx) => {
          const alexId = await asSpecOwner(tx)
          const [samUser] = await tx
            .insert(usersTable)
            .values({
              ...acceptedTerms(),
              email: SAM_EMAIL,
              name: 'Sam Fictif',
            })
            .returning({ id: usersTable.id })
          const side = (id: string): Side => {
            const database = { db: tx } as never
            const act = () => setOwner(tx, id)
            return {
              id,
              act,
              shared: new SharedBudgetsService(database),
              linked: new LinkedService(database),
              category: async (name) => {
                await act()
                const [row] = await tx
                  .insert(categoriesTable)
                  .values({
                    slug: `sb_${randomUUID().slice(0, 8)}`,
                    name,
                    kind: 'expense',
                  })
                  .returning({ id: categoriesTable.id })
                return row.id
              },
              contact: async (name) => {
                await act()
                const [row] = await tx
                  .insert(contactsTable)
                  .values({ name })
                  .returning({ id: contactsTable.id })
                return row.id
              },
              bank: async (periodEnd) => {
                await act()
                const [account] = await tx
                  .insert(accountsTable)
                  .values({ name: 'Compte fictif', type: 'checking' })
                  .returning()
                const [bankImport] = await tx
                  .insert(importsTable)
                  .values({
                    accountId: account.id,
                    source: 'cic_csv',
                    fileName: 'releve-fictif.csv',
                    fileHash: randomUUID(),
                    periodStart: `${MONTH}-01`,
                    periodEnd,
                    committedAt: new Date(`${periodEnd}T20:00:00Z`),
                  })
                  .returning()
                return async (
                  day,
                  cents,
                  categoryId,
                  label = 'CB COMMERCE FICTIF',
                ) => {
                  await act()
                  const [row] = await tx
                    .insert(transactionsTable)
                    .values({
                      accountId: account.id,
                      importId: bankImport.id,
                      bookingDate: day,
                      amountCents: cents,
                      rawLabel: label,
                      kind: 'expense',
                      categoryId,
                      dedupeHash: randomUUID().replace(/-/g, ''),
                    })
                    .returning({ id: transactionsTable.id })
                  return row.id
                }
              },
            }
          }
          const alex = side(alexId)
          const sam = side(samUser.id)
          const link = async () => {
            const samForAlex = await alex.contact('Sam')
            await alex.act()
            await alex.linked.ask(samForAlex, { email: SAM_EMAIL })
            await sam.act()
            const [request] = await sam.linked.incoming()
            await sam.linked.accept({ linkId: request.id, contactName: 'Alex' })
            return { samForAlex }
          }
          await fn({ tx, alex, sam, link })
          throw ROLLBACK
        })
        .catch((error: unknown) => {
          if (error !== ROLLBACK) throw error
        })
    }

    /** `write` fails with the Postgres error `code`, in a savepoint. */
    async function refused(
      tx: Tx,
      code: string,
      write: (t: Tx) => Promise<unknown>,
    ) {
      await expect(
        tx.transaction(async (nested) => {
          await write(nested)
        }),
      ).rejects.toMatchObject({ cause: { code } })
    }

    /** Alex creates it, Sam joins; one line « Courses » of 600 €. */
    async function started(f: {
      alex: Side
      sam: Side
      link: () => Promise<{ samForAlex: string }>
    }) {
      const { samForAlex } = await f.link()
      await f.alex.act()
      const created = await f.alex.shared.create(samForAlex)
      await f.sam.act()
      const listed = await f.sam.shared.list()
      expect(listed.budgets).toEqual([
        { id: created.id, partnerName: 'Alex', state: 'invited' },
      ])
      await f.sam.shared.join(created.id)
      await f.alex.act()
      await f.alex.shared.createLine({
        budgetId: created.id,
        name: 'Courses',
        icon: 'shopping-cart',
        targetCents: 60000,
        month: MONTH,
      })
      const month = await f.alex.shared.month(created.id, MONTH)
      return { budgetId: created.id, lineId: month.lines[0].id }
    }

    it('totals both members’ parts per line, each from their own categories', async () => {
      await withUsers(async (f) => {
        const { alex, sam } = f
        const { budgetId, lineId } = await started(f)
        const alexFood = await alex.category('Alimentation')
        const alexRow = await alex.bank(`${MONTH}-30`)
        await alexRow(`${MONTH}-03`, -12000, alexFood)
        await alexRow(`${MONTH}-20`, -9000, alexFood)
        await alex.act()
        await alex.shared.mapLine({
          lineId,
          categoryIds: [alexFood],
          shareDetail: false,
        })

        const samShopping = await sam.category('Courses')
        const samRow = await sam.bank(`${MONTH}-30`)
        await samRow(`${MONTH}-05`, -18500, samShopping)
        await sam.act()
        await sam.shared.mapLine({
          lineId,
          categoryIds: [samShopping],
          shareDetail: false,
        })
        await sam.shared.month(budgetId, MONTH)

        await alex.act()
        const month = await alex.shared.month(budgetId, MONTH)
        expect(month.state).toBe('joined')
        expect(month.partnerName).toBe('Sam')
        expect(month.comparedThrough).toBeNull()
        expect(month.lines[0]).toMatchObject({
          name: 'Courses',
          targetCents: 60000,
          meCents: 21000,
          partnerCents: 18500,
          spentCents: 39500,
          remainingCents: 20500,
          status: 'under',
          categoryIds: [alexFood],
          shareDetail: false,
          partnerShares: false,
        })
        expect(month.totals).toMatchObject({
          targetCents: 60000,
          spentCents: 39500,
        })
        // Sam sees the same totals, from his side.
        await sam.act()
        const samView = await sam.shared.month(budgetId, MONTH)
        expect(samView.lines[0]).toMatchObject({
          meCents: 18500,
          partnerCents: 21000,
        })
        expect(samView.partnerName).toBe('Alex')
      })
    })

    it('counts a shared expense once: only each member’s own part', async () => {
      await withUsers(async (f) => {
        const { alex } = f
        const { budgetId, lineId } = await started(f)
        const alexFood = await alex.category('Alimentation')
        const alexRow = await alex.bank(`${MONTH}-30`)
        // Alex paid 80 €, half of it owed to him by Sam.
        const dinner = await alexRow(`${MONTH}-10`, -8000, alexFood)
        await alex.act()
        const samContact = await alex.contact('Sam bis')
        await f.tx.insert(receivablesTable).values({
          direction: 'owed_to_me',
          transactionId: dinner,
          contactId: samContact,
          amountCents: 4000,
        })
        await alex.shared.mapLine({
          lineId,
          categoryIds: [alexFood],
          shareDetail: false,
        })
        const month = await alex.shared.month(budgetId, MONTH)
        expect(month.lines[0].meCents).toBe(4000)
      })
    })

    it('compares a partial month like for like', async () => {
      await withUsers(async (f) => {
        const { alex, sam } = f
        const { budgetId, lineId } = await started(f)
        const alexFood = await alex.category('Alimentation')
        const alexRow = await alex.bank(`${MONTH}-30`)
        await alexRow(`${MONTH}-04`, -10000, alexFood)
        await alexRow(`${MONTH}-25`, -20000, alexFood)
        await alex.act()
        await alex.shared.mapLine({
          lineId,
          categoryIds: [alexFood],
          shareDetail: false,
        })
        // Sam's statements stop on the 15th.
        const samFood = await sam.category('Courses')
        const samRow = await sam.bank(`${MONTH}-15`)
        await samRow(`${MONTH}-12`, -5000, samFood)
        await sam.act()
        await sam.shared.mapLine({
          lineId,
          categoryIds: [samFood],
          shareDetail: false,
        })
        await sam.shared.month(budgetId, MONTH)

        await alex.act()
        const month = await alex.shared.month(budgetId, MONTH)
        expect(
          month.members.map((m) => [m.member, m.status, m.dataUntil]),
        ).toEqual([
          ['me', 'complete', null],
          ['partner', 'partial', `${MONTH}-15`],
        ])
        expect(month.comparedThrough).toBe(15)
        // Through the 15th: Alex's 100 € and Sam's 50 €, against half the target.
        expect(month.lines[0]).toMatchObject({
          spentCents: 35000,
          comparedCents: 15000,
          paceCents: 30000,
          status: 'under',
        })
      })
    })

    it('shows the other’s operations only where they share them', async () => {
      await withUsers(async (f) => {
        const { alex, sam } = f
        const { budgetId, lineId } = await started(f)
        const samFood = await sam.category('Courses')
        const samRow = await sam.bank(`${MONTH}-30`)
        await samRow(`${MONTH}-12`, -5000, samFood, 'CB EPICERIE FICTIVE')
        await sam.act()
        await sam.shared.mapLine({
          lineId,
          categoryIds: [samFood],
          shareDetail: false,
        })
        await sam.shared.month(budgetId, MONTH)

        await alex.act()
        expect((await alex.shared.lineDetail(lineId, MONTH)).partner).toBeNull()
        // Only a day's total crossed over, never the label.
        const rows = await f.tx
          .select({ label: sharedBudgetSpendingTable.label })
          .from(sharedBudgetSpendingTable)
        expect(rows).toEqual([{ label: null }])

        await sam.act()
        await sam.shared.mapLine({
          lineId,
          categoryIds: [samFood],
          shareDetail: true,
        })
        await alex.act()
        expect(
          (await alex.shared.month(budgetId, MONTH)).lines[0].partnerShares,
        ).toBe(true)
        expect((await alex.shared.lineDetail(lineId, MONTH)).partner).toEqual([
          {
            bookedOn: `${MONTH}-12`,
            label: 'CB EPICERIE FICTIVE',
            amountCents: 5000,
          },
        ])
      })
    })

    it('never lets one read the other’s rows or another’s budget', async () => {
      await withUsers(async (f) => {
        const { alex, sam } = f
        const { budgetId, lineId } = await started(f)
        const alexFood = await alex.category('Alimentation')
        await alex.act()
        await alex.shared.mapLine({
          lineId,
          categoryIds: [alexFood],
          shareDetail: true,
        })
        // Sam reads the budget, never Alex's mapping or categories.
        await sam.act()
        expect(await f.tx.select().from(sharedBudgetCategoriesTable)).toEqual(
          [],
        )
        expect(
          await f.tx
            .select()
            .from(categoriesTable)
            .where(eq(categoriesTable.id, alexFood)),
        ).toEqual([])
        // A mapping only uses the member's own categories.
        await expect(
          sam.shared.mapLine({
            lineId,
            categoryIds: [alexFood],
            shareDetail: false,
          }),
        ).rejects.toThrow()
        await refused(f.tx, '23514', (t) =>
          t
            .insert(sharedBudgetCategoriesTable)
            .values({ budgetId, lineId, categoryId: alexFood }),
        )
        // A third user sees nothing of it.
        const [lea] = await f.tx
          .insert(usersTable)
          .values({
            ...acceptedTerms(),
            email: 'lea-budget@capi.test',
            name: 'Léa Fictive',
          })
          .returning({ id: usersTable.id })
        await setOwner(f.tx, lea.id)
        const outsider = new SharedBudgetsService({ db: f.tx } as never)
        expect(await f.tx.select().from(sharedBudgetsTable)).toEqual([])
        expect(await f.tx.select().from(sharedBudgetLinesTable)).toEqual([])
        expect(await f.tx.select().from(sharedBudgetMonthsTable)).toEqual([])
        await expect(outsider.month(budgetId, MONTH)).rejects.toThrow(
          NotFoundException,
        )
      })
    })

    it('keeps each side to its own columns and rows', async () => {
      await withUsers(async (f) => {
        const { alex, sam } = f
        const { budgetId } = await started(f)
        await alex.act()
        await alex.shared.month(budgetId, MONTH)
        // Sam can't write Alex's month, nor clear Alex's side.
        await sam.act()
        await refused(f.tx, '23514', (t) =>
          t
            .delete(sharedBudgetMonthsTable)
            .where(eq(sharedBudgetMonthsTable.memberUserId, alex.id)),
        )
        await refused(f.tx, '23514', (t) =>
          t
            .update(sharedBudgetsTable)
            .set({ firstUserId: null })
            .where(eq(sharedBudgetsTable.id, budgetId)),
        )
        // Nobody deletes a budget both are in.
        await refused(f.tx, '23514', (t) =>
          t
            .delete(sharedBudgetsTable)
            .where(eq(sharedBudgetsTable.id, budgetId)),
        )
        // Only linked people share a budget.
        const [lea] = await f.tx
          .insert(usersTable)
          .values({
            ...acceptedTerms(),
            email: 'lea2-budget@capi.test',
            name: 'Léa Fictive',
          })
          .returning({ id: usersTable.id })
        await refused(f.tx, '23514', (t) =>
          t.insert(sharedBudgetsTable).values({ secondUserId: lea.id }),
        )
        // Joining twice is refused.
        await expect(sam.shared.join(budgetId)).rejects.toThrow(
          ConflictException,
        )
      })
    })

    it('keeps line names and shared labels under the budget’s own key (#750)', async () => {
      setUserTextEncryption(true)
      try {
        await withUsers(async (f) => {
          const { alex, sam, tx } = f
          const alexKeys = await giveSpecKeys(tx, alex.id)
          const samKeys = await giveSpecKeys(tx, sam.id)
          // Made before the key: « Courses » is clear until a request moves it.
          const { budgetId, lineId } = await started(f)
          const samFood = await sam.category('Alimentation')
          const samRow = await sam.bank(`${MONTH}-30`)
          await samRow(`${MONTH}-12`, -5000, samFood, 'CB EPICERIE FICTIVE')
          await asSpecRequest(tx, samKeys, async () => {
            await sam.shared.mapLine({
              lineId,
              categoryIds: [samFood],
              shareDetail: true,
            })
            await sam.shared.month(budgetId, MONTH)
          })
          const read = await asSpecRequest(tx, alexKeys, async () => ({
            month: await alex.shared.month(budgetId, MONTH),
            detail: await alex.shared.lineDetail(lineId, MONTH),
          }))
          expect(read.month.lines[0].name).toBe('Courses')
          expect(read.detail.partner).toEqual([
            {
              bookedOn: `${MONTH}-12`,
              label: 'CB EPICERIE FICTIVE',
              amountCents: 5000,
            },
          ])
          const dump = () =>
            asTableOwner(tx, async () => ({
              lines: [
                ...(await tx.execute<{ name: string }>(
                  sql`select name from shared_budget_lines`,
                )),
              ],
              spending: [
                ...(await tx.execute<{ label: string }>(
                  sql`select label from shared_budget_spending`,
                )),
              ],
              copies: [
                ...(await tx.execute<{ member_user_id: string }>(
                  sql`select member_user_id from shared_object_keys where budget_id is not null`,
                )),
              ],
            }))
          const raw = await dump()
          expect(raw.lines[0].name).toMatch(/^sk:v1:/)
          expect(raw.spending[0].label).toMatch(/^sk:v1:/)
          expect(JSON.stringify(raw)).not.toMatch(/Courses|EPICERIE/)
          expect(raw.copies).toHaveLength(2)

          // Leaving destroys the leaver's copy; the other keeps the budget.
          await asSpecRequest(tx, samKeys, () => sam.shared.leave(budgetId))
          expect((await dump()).copies).toEqual([{ member_user_id: alex.id }])
          const alone = await asSpecRequest(tx, alexKeys, () =>
            alex.shared.month(budgetId, MONTH),
          )
          expect(alone.lines[0].name).toBe('Courses')
          // Clear text is refused once the budget has a key.
          await refused(tx, '23514', (t) =>
            t.execute(
              sql`update shared_budget_lines set name = 'Sorties' where id = ${lineId}`,
            ),
          )
        })
      } finally {
        setUserTextEncryption(undefined)
      }
    })

    it('leaves the history with whoever remains, and goes with the last one', async () => {
      await withUsers(async (f) => {
        const { alex, sam } = f
        const { budgetId, lineId } = await started(f)
        const samFood = await sam.category('Courses')
        const samRow = await sam.bank(`${MONTH}-30`)
        await samRow(`${MONTH}-12`, -5000, samFood)
        await sam.act()
        await sam.shared.mapLine({
          lineId,
          categoryIds: [samFood],
          shareDetail: false,
        })
        await sam.shared.month(budgetId, MONTH)
        await sam.shared.leave(budgetId)
        // Sam's own data stays; his mapping goes.
        expect(await f.tx.select().from(sharedBudgetCategoriesTable)).toEqual(
          [],
        )
        expect(
          await f.tx
            .select({ id: categoriesTable.id })
            .from(categoriesTable)
            .where(eq(categoriesTable.id, samFood)),
        ).toHaveLength(1)

        await alex.act()
        const month = await alex.shared.month(budgetId, MONTH)
        expect(month.state).toBe('alone')
        expect(month.lines[0].partnerCents).toBe(5000)
        await alex.shared.leave(budgetId)
        expect(await f.tx.select().from(sharedBudgetsTable)).toEqual([])
        await asSpecOwner(f.tx)
        const [{ n }] = await f.tx.execute<{ n: number }>(
          sql`select count(*)::int as n from shared_budget_lines`,
        )
        expect(n).toBe(0)
      })
    })
  },
)
