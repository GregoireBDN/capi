import { asSpecOwner } from '#/database/testing/spec-owner'
import {
  IMPORT_MAX_LINES,
  TOO_MANY_LINES_MESSAGE,
} from '#/imports/upload/line-cap'
import '#/load-env'
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common'
import { asc, eq } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { CategorizationRulesService } from '#/categories/categorization-rules.service'
import * as schema from '#/database/schema'
import {
  accountsTable,
  categoriesTable,
  categorizationRulesTable,
  importsTable,
  transactionsTable,
} from '#/database/schema'
import {
  type CicRow,
  cicCsv,
  cp1252,
  withBalances,
} from '#/imports/testing/cic-csv-fixture'
import type { ImportDetailDto } from './dto/import.dto'
import { ImportsService, type PreviewImportInput } from './imports.service'
import { PENDING_PREVIEW_TTL_MS } from './pending-imports'
import { ImportProfilesService } from '#/imports/profiles/import-profiles.service'
import { bankRows } from '#/transactions/testing/bank-rows'
import {
  cicStatementPdf,
  type FixtureAccount,
} from '#/imports/testing/cic-pdf-fixture'
import {
  BNP_CSV,
  LBP_CSV,
  LCL_CSV,
  TRADE_REPUBLIC_CSV,
  tradeRepublicCsv,
} from '#/imports/testing/bank-files-fixture'
import { makePdf } from '#/imports/testing/make-pdf'
import { payslipReader } from '#/payslips/pdf/payslip.reader'
import { makePayslipPdf } from '#/payslips/testing/payslip-pdf-fixture'
import { DocumentReaders } from './readers/document-readers'

/**
 * Integration checks of the import pipeline against the migrated database
 * (locally: `docker compose up -d` and `pnpm db:migrate`). Every test runs in
 * a transaction that is rolled back, so the local database is left untouched.
 * Skipped when no DATABASE_URL is configured.
 *
 * Synthetic data only: fake labels, amounts and balances.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')

/** The payslips module registers its reader so in the app (#974). */
const documents = new DocumentReaders()
documents.register(payslipReader)

const SALARY = 'VIR SEPA SALAIRE SOCIETE FICTIVE OCT'
const COFFEE = 'PAIEMENT CB 0210 VILLE-EXEMPLE CAFE DE LA GARE CARTE 1234 ABCD'
const GROCERIES = 'PAIEMENT CB 0310 VILLE-EXEMPLE FAUXMARCHE CARTE 1234 ABCD'
const INSURANCE = 'PRLV SEPA ACME ASSURANCE 1234567890'
const BAKERY = 'PAIEMENT CB 0510 VILLE-EXEMPLE BOULANGERIE TEST CARTE 1234 ABCD'

const OPENING = 100_000

/** Oct 1–5, balances chained from OPENING, with two identical coffees on the 2nd. */
const HISTORY: CicRow[] = withBalances(OPENING, [
  { date: '2026-10-01', amountCents: 245_000, label: SALARY },
  { date: '2026-10-02', amountCents: -390, label: COFFEE },
  { date: '2026-10-02', amountCents: -390, label: COFFEE },
  { date: '2026-10-03', amountCents: -4_250, label: GROCERIES },
  { date: '2026-10-04', amountCents: -1_200, label: INSURANCE },
  { date: '2026-10-05', amountCents: -180, label: BAKERY },
])

/** Oct 1–3. */
const FILE_A = cicCsv(HISTORY.slice(0, 4))
/** Oct 3–5: overlaps FILE_A on the 3rd. */
const FILE_B = cicCsv(HISTORY.slice(3))

interface Fixture {
  tx: Tx
  service: ImportsService
  accountId: string
  groceries: string
  salary: string
  groceriesRule: string
  /** Stand-in for the recurring detection run after a commit or an undo. */
  detectNow: ReturnType<typeof vi.fn>
  preview: (
    file: Buffer,
    accountId?: string,
    options?: Pick<PreviewImportInput, 'source' | 'profileId'>,
  ) => Promise<ImportDetailDto>
}

describe.skipIf(!process.env.DATABASE_URL)('ImportsService (database)', () => {
  let client: postgres.Sql
  let db: Db

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })

  afterAll(async () => {
    await client.end()
  })

  async function withFixture(fn: (f: Fixture) => Promise<void>) {
    await db
      .transaction(async (tx) => {
        await asSpecOwner(tx)
        // Deterministic categorization: only the rules created below.
        await tx.delete(categorizationRulesTable)
        const [account] = await tx
          .insert(accountsTable)
          .values({ name: 'Test checking', type: 'checking' })
          .returning()
        const [groceries, salary] = await tx
          .insert(categoriesTable)
          .values([
            {
              slug: 'import_test_groceries',
              name: 'Import test groceries',
              kind: 'expense',
            },
            {
              slug: 'import_test_salary',
              name: 'Import test salary',
              kind: 'income',
            },
          ])
          .returning()
        const [groceriesRule] = await tx
          .insert(categorizationRulesTable)
          .values([
            {
              position: 0,
              labelPattern: 'fauxmarche',
              categoryId: groceries.id,
            },
            { position: 1, labelPattern: 'salaire', categoryId: salary.id },
          ])
          .returning()

        // The services only read `db`; their transactions become savepoints.
        const database = { db: tx } as never
        const detectNow = vi.fn()
        const service = new ImportsService(
          database,
          new CategorizationRulesService(database),
          new ImportProfilesService(database),
          { detectNow } as never,
          documents,
        )
        await fn({
          tx,
          service,
          accountId: account.id,
          groceries: groceries.id,
          salary: salary.id,
          groceriesRule: groceriesRule.id,
          detectNow,
          preview: (file, accountId = account.id, options = {}) =>
            service.preview({
              accountId,
              fileName: 'export.csv',
              buffer: file,
              ...options,
            }),
        })
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  async function storedTransactions(tx: Tx, accountId: string) {
    return tx
      .select()
      .from(transactionsTable)
      .where(eq(transactionsTable.accountId, accountId))
      .orderBy(
        asc(transactionsTable.bookingDate),
        asc(transactionsTable.dedupeHash),
      )
  }

  function statuses(detail: ImportDetailDto) {
    return detail.preview!.rows.map((row) => row.status)
  }

  describe("a bank's own export, read without a saved format", () => {
    it.each([
      ['bnp_csv', Buffer.from(BNP_CSV, 'latin1'), 3],
      ['lcl_csv', Buffer.from(LCL_CSV, 'latin1'), 4],
      ['trade_republic_csv', TRADE_REPUBLIC_CSV, 4],
    ] as const)('%s: a re-import adds nothing', async (source, file, count) => {
      await withFixture(async ({ tx, service, preview, accountId }) => {
        const detail = await preview(file)
        expect(detail).toMatchObject({
          source,
          counts: { rows: count, new: count, issues: 0 },
        })
        await service.commit(detail.id, {})
        expect(await storedTransactions(tx, accountId)).toHaveLength(count)
        // Recognised, and asked for by name.
        for (const options of [{}, { source }]) {
          expect(
            (await preview(file, accountId, options)).counts,
          ).toMatchObject({ new: 0, duplicates: count })
        }
      })
    })

    it('refuses a file of another layout asked for by name', async () => {
      await withFixture(async ({ preview, accountId }) => {
        for (const source of [
          'bnp_csv',
          'lcl_csv',
          'trade_republic_csv',
        ] as const) {
          await expect(preview(FILE_A, accountId, { source })).rejects.toThrow(
            BadRequestException,
          )
        }
      })
    })

    it('files a trade as a transfer, never an expense, until a rule says more (#1654)', async () => {
      await withFixture(async (f) => {
        const { tx, service, preview, accountId, salary } = f
        const file = tradeRepublicCsv([
          {
            category: 'TRADING',
            type: 'BUY',
            amount: '-10.000000',
            description: 'Buy trade ZZ',
          },
          {
            category: 'TRADING',
            type: 'SELL',
            amount: '20.000000',
            description: 'Sell trade ZZ salaire',
          },
          { amount: '-1.005000', description: 'ZZ illisible' },
        ])
        const first = await preview(file)
        // Checked again as a whole once a line is typed: still transfers.
        const detail = await service.fixLine(first.id, 4, {
          bookingDate: '2026-10-01',
          amountCents: -100,
          rawLabel: 'ZZ lisible',
        })
        expect(
          detail.preview!.rows.map((r) => [
            r.kind,
            r.categoryId,
            r.needsReview,
          ]),
        ).toEqual([
          ['transfer', null, true],
          ['income', salary, false],
          ['expense', null, true],
        ])
        expect(detail.preview!.rows[0]).not.toHaveProperty('ownMove')
        await service.commit(detail.id, {})
        const stored = await storedTransactions(tx, accountId)
        expect(stored.map((t) => [t.amountCents, t.kind]).sort()).toEqual([
          [-100, 'expense'],
          [-1000, 'transfer'],
          [2000, 'income'],
        ])
      })
    })
  })

  describe('a first statement, without any rule (#1567)', () => {
    it('is filed by Capi’s list, and undone as if untouched', async () => {
      await withFixture(async ({ tx, service, preview, accountId }) => {
        await tx.delete(categorizationRulesTable)
        await tx
          .insert(categoriesTable)
          .values(
            ['groceries', 'restaurants_cafes', 'insurance', 'rent'].map(
              (slug) => ({ slug, name: slug, kind: 'expense' as const }),
            ),
          )
          .onConflictDoNothing()
        const names = new Map(
          (await tx.select().from(categoriesTable)).map((c) => [c.id, c.slug]),
        )
        const spent = (label: string, date: string) => ({
          date,
          amountCents: -1_000,
          label,
        })
        const detail = await preview(
          cicCsv(
            withBalances(OPENING, [
              spent('VIR SEPA LOYER AGENCE IMAGINAIRE', '2026-10-01'),
              spent('CB SUPERMARCHE DU CENTRE 02/10', '2026-10-02'),
              spent(COFFEE, '2026-10-03'),
              spent(INSURANCE, '2026-10-04'),
              spent('CB MAISON LENOIR 05/10', '2026-10-05'),
            ]),
          ),
        )
        await service.commit(detail.id, {})

        const stored = await storedTransactions(tx, accountId)
        expect(
          stored.map((t) => [
            t.categoryId && names.get(t.categoryId),
            t.autoFiled,
            t.needsReview,
          ]),
        ).toEqual([
          ['rent', true, false],
          ['groceries', true, false],
          ['restaurants_cafes', true, false],
          ['insurance', true, false],
          [null, false, true],
        ])
        expect(await service.findOne(detail.id)).toMatchObject({
          undo: { editedCount: 0 },
        })
      })
    })
  })

  describe('preview', () => {
    it('classifies, categorizes and checks a file without writing transactions', async () => {
      await withFixture(async ({ tx, preview, accountId }) => {
        const result = await preview(
          cicCsv(HISTORY.slice(0, 4), ['32/10/2026;;-1,00;;FAUX;1,00']),
        )

        expect(result).toMatchObject({
          status: 'pending',
          source: 'cic_csv',
          fileName: 'export.csv',
          accountName: 'Test checking',
          periodStart: '2026-10-01',
          periodEnd: '2026-10-03',
          committedAt: null,
          alreadyImported: null,
          counts: {
            rows: 4,
            new: 4,
            duplicates: 0,
            conflicts: 0,
            issues: 1,
            inserted: 0,
            skipped: 0,
          },
        })
        expect(result.preview!.issues).toEqual([
          {
            lineNumber: 6,
            message: expect.stringContaining('date'),
            cells: [
              { column: 'Date', value: '32/10/2026', field: 'date' },
              { column: 'Date de valeur', value: '', field: 'valueDate' },
              { column: 'Débit', value: '-1,00', field: 'debit' },
              { column: 'Crédit', value: '', field: 'credit' },
              { column: 'Libellé', value: 'FAUX', field: 'label' },
              { column: 'Solde', value: '1,00', field: 'balance' },
            ],
            draft: {
              bookingDate: null,
              valueDate: null,
              amountCents: -100,
              balanceAfterCents: 100,
              rawLabel: 'FAUX',
            },
          },
        ])
        expect(result.preview!.rows[0]).toMatchObject({
          index: 0,
          lineNumber: 2,
          bookingDate: '2026-10-01',
          amountCents: 245_000,
          rawLabel: SALARY,
          status: 'new',
          existing: null,
        })
        expect(result.preview!.rows[0]).not.toHaveProperty('dedupeHash')
        // No stored balance before the file: only the file itself is checked.
        expect(result.preview!.continuity).toMatchObject({
          checked: true,
          ok: true,
          gaps: [],
        })

        expect(await storedTransactions(tx, accountId)).toHaveLength(0)
        const [record] = await tx
          .select()
          .from(importsTable)
          .where(eq(importsTable.id, result.id))
        expect(record.committedAt).toBeNull()
        expect(record.fileHash).toMatch(/^[0-9a-f]{64}$/)
        expect(record.preview?.rows).toHaveLength(4)
      })
    })

    it('applies the rules and flags unmatched rows for review', async () => {
      await withFixture(
        async ({ preview, groceries, salary, groceriesRule }) => {
          const rows = (await preview(FILE_A)).preview!.rows

          expect(rows[0]).toMatchObject({
            categoryId: salary,
            kind: 'income',
            needsReview: false,
          })
          expect(rows[1]).toMatchObject({
            categoryId: null,
            ruleId: null,
            kind: 'expense',
            needsReview: true,
          })
          expect(rows[3]).toMatchObject({
            categoryId: groceries,
            ruleId: groceriesRule,
            kind: 'expense',
            needsReview: false,
          })
        },
      )
    })

    it('rejects a file that is not a CIC export with a clear message', async () => {
      await withFixture(async ({ preview, accountId }) => {
        const unknown = cp1252(
          'Date,Amount,Description\r\n2026-10-01,-1.00,Test\r\n',
        )
        const error = await preview(unknown, accountId, {
          source: 'cic_csv',
        }).catch((e: unknown) => e)
        expect(error).toBeInstanceOf(BadRequestException)
        expect((error as BadRequestException).message).toMatch(
          /^Not a CIC CSV export: missing column/,
        )
        await expect(
          preview(Buffer.alloc(0), accountId, { source: 'cic_csv' }),
        ).rejects.toThrow('Not a CIC CSV export: the file is empty')
        // Without a source, a header no reader knows (#431).
        await expect(preview(unknown)).rejects.toThrow(
          /^Unrecognised CSV format/,
        )
      })
    })

    it('refuses a CSV of more than 20 000 lines before reading it (#859)', async () => {
      await withFixture(async ({ tx, preview, accountId }) => {
        const blank = Buffer.from(
          `date;label;amount\n${'\n'.repeat(IMPORT_MAX_LINES)}`,
        )
        for (const source of [undefined, 'cic_csv', 'standard_csv'] as const) {
          await expect(
            preview(blank, accountId, source ? { source } : {}),
          ).rejects.toThrow(TOO_MANY_LINES_MESSAGE)
        }
        const profiles = new ImportProfilesService({ db: tx } as never)
        await expect(profiles.inspect(blank)).rejects.toThrow(
          TOO_MANY_LINES_MESSAGE,
        )
      })
    })

    it('only imports into existing, active checking or savings accounts', async () => {
      await withFixture(async ({ tx, preview }) => {
        const [pea, archived, card] = await tx
          .insert(accountsTable)
          .values([
            { name: 'Test PEA', type: 'brokerage' },
            { name: 'Closed', type: 'savings', archivedAt: new Date() },
            { name: 'Titres-restaurant', type: 'meal_voucher' },
          ])
          .returning()

        await expect(preview(FILE_A, pea.id)).rejects.toThrow(
          'checking or savings',
        )
        // The meal-voucher card is entered by hand (#298).
        await expect(preview(FILE_A, card.id)).rejects.toThrow(
          'checking or savings',
        )
        await expect(preview(FILE_A, archived.id)).rejects.toThrow('archived')
        await expect(
          preview(FILE_A, '00000000-0000-4000-8000-000000000000'),
        ).rejects.toBeInstanceOf(BadRequestException)
        expect(
          await tx
            .select()
            .from(importsTable)
            .where(eq(importsTable.accountId, pea.id)),
        ).toHaveLength(0)
      })
    })

    it('runs the recurring detection after a commit and an undo', async () => {
      await withFixture(async ({ service, preview, detectNow }) => {
        const discarded = await preview(FILE_A)
        await service.remove(discarded.id)
        expect(detectNow).not.toHaveBeenCalled()

        const committed = await service.commit((await preview(FILE_A)).id, {})
        expect(detectNow).toHaveBeenCalledTimes(1)
        await service.remove(committed.id)
        expect(detectNow).toHaveBeenCalledTimes(2)
      })
    })

    it('reports a gap in the running balance and an opening mismatch', async () => {
      await withFixture(async ({ service, preview }) => {
        // The 2nd coffee is missing: the next balance does not follow.
        const gap = await preview(cicCsv([...HISTORY.slice(0, 2), HISTORY[3]]))
        expect(gap.preview!.continuity).toMatchObject({
          checked: true,
          ok: false,
          gaps: [
            { lineNumber: 4, fromDate: '2026-10-02', toDate: '2026-10-03' },
          ],
          openingMismatch: null,
        })

        await service.commit((await preview(FILE_A)).id, {})
        // Starts on the 5th, skipping the insurance debit of the 4th.
        const next = await preview(cicCsv(HISTORY.slice(5)))
        expect(next.preview!.previousBalanceCents).toBe(HISTORY[3].balanceCents)
        expect(next.preview!.continuity).toMatchObject({
          checked: true,
          ok: false,
          openingMismatch: {
            fromDate: null,
            toDate: '2026-10-05',
            expectedCents: HISTORY[3].balanceCents! - 180,
            actualCents: HISTORY[5].balanceCents,
          },
        })
      })
    })

    it('discards pending previews older than a day', async () => {
      await withFixture(async ({ tx, preview }) => {
        const stale = await preview(FILE_A)
        await tx
          .update(importsTable)
          .set({
            createdAt: new Date(Date.now() - PENDING_PREVIEW_TTL_MS - 60_000),
          })
          .where(eq(importsTable.id, stale.id))
        const fresh = await preview(FILE_A)

        const ids = (
          await tx.select({ id: importsTable.id }).from(importsTable)
        ).map((r) => r.id)
        expect(ids).toContain(fresh.id)
        expect(ids).not.toContain(stale.id)
      })
    })
  })

  describe('commit', () => {
    it('writes the new rows atomically and records the counts', async () => {
      await withFixture(async ({ tx, service, preview, accountId }) => {
        const previewed = await preview(FILE_A)
        const committed = await service.commit(previewed.id, {})

        expect(committed).toMatchObject({
          status: 'committed',
          preview: null,
          counts: { rows: 4, new: 4, inserted: 4, duplicates: 0, skipped: 0 },
        })
        expect(committed.committedAt).toBeInstanceOf(Date)

        const stored = await storedTransactions(tx, accountId)
        expect(stored).toHaveLength(4)
        expect(stored.every((t) => t.importId === previewed.id)).toBe(true)
        // Two identical coffees on the same day are both kept.
        expect(stored.filter((t) => t.rawLabel === COFFEE)).toHaveLength(2)
        expect(stored.find((t) => t.rawLabel === SALARY)).toMatchObject({
          bookingDate: '2026-10-01',
          valueDate: '2026-10-01',
          amountCents: 245_000,
          balanceAfterCents: HISTORY[0].balanceCents,
          kind: 'income',
          needsReview: false,
        })

        const [record] = await tx
          .select()
          .from(importsTable)
          .where(eq(importsTable.id, previewed.id))
        expect(record.preview).toBeNull()
      })
    })

    it('flags for review a yearly fee charged again about a year later (#439)', async () => {
      await withFixture(
        async ({ tx, service, preview, accountId, groceries }) => {
          const CLUB = 'PRLV SEPA CLUB ANNUEL EXEMPLE'
          await tx.insert(categorizationRulesTable).values({
            position: 2,
            labelPattern: 'club annuel',
            categoryId: groceries,
          })
          // Last year's charge, from an earlier import.
          await tx.insert(transactionsTable).values(
            await bankRows(tx, [
              {
                accountId,
                bookingDate: '2025-10-04',
                amountCents: -9_000,
                rawLabel: CLUB,
                kind: 'expense',
                categoryId: groceries,
                dedupeHash: 'import-spec-club-2025',
              },
            ]),
          )
          const file = cicCsv(
            withBalances(OPENING, [
              { date: '2026-10-03', amountCents: -4_250, label: GROCERIES },
              { date: '2026-10-04', amountCents: -9_500, label: CLUB },
            ]),
          )
          await service.commit((await preview(file)).id, {})
          const stored = await storedTransactions(tx, accountId)
          expect(
            stored
              .filter((t) => t.bookingDate >= '2026-10-01')
              .map((t) => ({
                label: t.rawLabel,
                categoryId: t.categoryId,
                needsReview: t.needsReview,
              })),
          ).toEqual([
            { label: GROCERIES, categoryId: groceries, needsReview: false },
            // Categorized, still offered as « Payé chaque année ? ».
            { label: CLUB, categoryId: groceries, needsReview: true },
          ])
        },
      )
    })

    it('links transfers through a rule’s destination and to their other side (#296)', async () => {
      await withFixture(async ({ tx, service, preview, accountId }) => {
        const [livret, pea] = await tx
          .insert(accountsTable)
          .values([
            { name: 'Test livret', type: 'savings' },
            { name: 'Test PEA', type: 'brokerage' },
          ])
          .returning()
        const [moves] = await tx
          .insert(categoriesTable)
          .values({
            slug: 'import_test_moves',
            name: 'Import test moves',
            kind: 'transfer',
          })
          .returning()
        await tx.insert(categorizationRulesTable).values([
          {
            position: 2,
            labelPattern: 'courtier test',
            categoryId: moves.id,
            counterpartAccountId: pea.id,
          },
          { position: 3, labelPattern: 'vir livret', categoryId: moves.id },
        ])
        // The other side, already on the savings account.
        const [arrival] = await tx
          .insert(transactionsTable)
          .values(
            await bankRows(tx, {
              accountId: livret.id,
              bookingDate: '2026-10-03',
              amountCents: 20_000,
              rawLabel: 'VIR DEPUIS COMPTE COURANT',
              kind: 'transfer',
              dedupeHash: 'test-livret-arrival',
            }),
          )
          .returning()

        const file = cicCsv(
          withBalances(OPENING, [
            {
              date: '2026-10-01',
              amountCents: -50_000,
              label: 'VIR COURTIER TEST PEA',
            },
            { date: '2026-10-02', amountCents: -20_000, label: 'VIR LIVRET A' },
          ]),
        )
        await service.commit((await preview(file)).id, {})

        const stored = await storedTransactions(tx, accountId)
        expect(
          stored.map((t) => [t.rawLabel, t.kind, t.counterpartAccountId]),
        ).toEqual([
          ['VIR COURTIER TEST PEA', 'transfer', pea.id],
          ['VIR LIVRET A', 'transfer', livret.id],
        ])
        const [other] = await tx
          .select()
          .from(transactionsTable)
          .where(eq(transactionsTable.id, arrival.id))
        expect(other.counterpartAccountId).toBe(accountId)
      })
    })

    it('refuses to commit twice', async () => {
      await withFixture(async ({ service, preview }) => {
        const { id } = await preview(FILE_A)
        await service.commit(id, {})
        await expect(service.commit(id, {})).rejects.toBeInstanceOf(
          ConflictException,
        )
        await expect(
          service.commit('00000000-0000-4000-8000-000000000000', {}),
        ).rejects.toBeInstanceOf(NotFoundException)
      })
    })

    it('treats a re-imported file as all duplicates and flags it', async () => {
      await withFixture(async ({ tx, service, preview, accountId }) => {
        const first = await service.commit((await preview(FILE_A)).id, {})

        const again = await preview(FILE_A)
        expect(statuses(again)).toEqual([
          'duplicate',
          'duplicate',
          'duplicate',
          'duplicate',
        ])
        expect(again.alreadyImported).toEqual({
          importId: first.id,
          committedAt: first.committedAt,
        })
        expect(again.preview!.rows[1].existing).toMatchObject({
          bookingDate: '2026-10-02',
          amountCents: -390,
          rawLabel: COFFEE,
        })

        const committed = await service.commit(again.id, {})
        expect(committed.counts).toMatchObject({ inserted: 0, duplicates: 4 })
        expect(await storedTransactions(tx, accountId)).toHaveLength(4)
      })
    })

    it('only adds the rows of an overlapping file that are not stored yet', async () => {
      await withFixture(async ({ tx, service, preview, accountId }) => {
        await service.commit((await preview(FILE_A)).id, {})

        const overlap = await preview(FILE_B)
        expect(statuses(overlap)).toEqual(['duplicate', 'new', 'new'])
        // Continues from the stored balance of the 2nd.
        expect(overlap.preview!.previousBalanceCents).toBe(
          HISTORY[2].balanceCents,
        )
        expect(overlap.preview!.continuity.ok).toBe(true)

        const committed = await service.commit(overlap.id, {})
        expect(committed.counts).toMatchObject({ inserted: 2, duplicates: 1 })
        expect(await storedTransactions(tx, accountId)).toHaveLength(6)
      })
    })

    it('counts rows stored by another import since the preview as duplicates', async () => {
      await withFixture(async ({ tx, service, preview, accountId }) => {
        const pending = await preview(FILE_A)
        await service.commit((await preview(FILE_B)).id, {})

        const committed = await service.commit(pending.id, {})
        // The groceries row of the 3rd landed with FILE_B meanwhile.
        expect(committed.counts).toMatchObject({
          rows: 4,
          new: 4,
          inserted: 3,
          duplicates: 1,
        })
        expect(await storedTransactions(tx, accountId)).toHaveLength(6)
      })
    })

    it('imports or skips conflicts with another source as resolved', async () => {
      await withFixture(async ({ tx, service, preview, accountId }) => {
        // Same coffee and groceries, entered by another source (other labels).
        const [history] = await tx
          .insert(importsTable)
          .values({
            accountId,
            source: 'spreadsheet',
            fileName: 'history.xlsx',
            fileHash: 'f'.repeat(64),
            committedAt: new Date(),
          })
          .returning()
        await tx.insert(transactionsTable).values(
          await bankRows(
            tx,
            [
              {
                bookingDate: '2026-10-02',
                amountCents: -390,
                rawLabel: 'Café de la gare',
              },
              {
                bookingDate: '2026-10-03',
                amountCents: -4_250,
                rawLabel: 'Fauxmarché Ville-Exemple',
              },
            ].map((t, i) => ({
              ...t,
              accountId,
              importId: history.id,
              kind: 'expense' as const,
              dedupeHash: `history-test-${i}`,
            })),
          ),
        )

        const previewed = await preview(FILE_A)
        expect(previewed.counts).toMatchObject({ new: 2, conflicts: 2 })
        const conflicts = previewed.preview!.rows.filter(
          (row) => row.status === 'conflict',
        )
        expect(conflicts.map((row) => row.rawLabel)).toEqual([
          COFFEE,
          GROCERIES,
        ])
        expect(conflicts[0].existing).toMatchObject({
          bookingDate: '2026-10-02',
          amountCents: -390,
          rawLabel: 'Café de la gare',
        })
        expect(conflicts[0].conflictReason).toMatch(/^Same amount, same day/)

        // Import the coffee conflict; the groceries one has no decision → skipped.
        const committed = await service.commit(previewed.id, {
          conflictResolutions: [
            { rowIndex: conflicts[0].index, action: 'import' },
          ],
        })
        expect(committed.counts).toMatchObject({
          inserted: 3,
          skipped: 1,
          duplicates: 0,
        })
        const stored = await storedTransactions(tx, accountId)
        expect(stored.filter((t) => t.rawLabel === COFFEE)).toHaveLength(2)
        expect(stored.filter((t) => t.rawLabel === GROCERIES)).toHaveLength(0)

        // Re-importing: the imported conflict got its own hash → duplicate;
        // the skipped one is still a conflict.
        const again = await preview(FILE_A)
        expect(statuses(again)).toEqual([
          'duplicate',
          'duplicate',
          'duplicate',
          'conflict',
        ])
      })
    })

    it('skips a conflict resolved as skip', async () => {
      await withFixture(async ({ tx, service, preview, accountId }) => {
        await tx.insert(transactionsTable).values(
          await bankRows(tx, {
            accountId,
            bookingDate: '2026-10-01',
            amountCents: 245_000,
            rawLabel: 'Salaire société fictive',
            kind: 'income',
            dedupeHash: 'history-test-salary',
          }),
        )
        const previewed = await preview(FILE_A)
        expect(statuses(previewed)[0]).toBe('conflict')

        const committed = await service.commit(previewed.id, {
          conflictResolutions: [{ rowIndex: 0, action: 'skip' }],
        })
        expect(committed.counts).toMatchObject({ inserted: 3, skipped: 1 })
        expect(await storedTransactions(tx, accountId)).toHaveLength(4)
      })
    })

    it('validates the resolutions and category overrides', async () => {
      await withFixture(async ({ service, preview }) => {
        const { id } = await preview(FILE_A)
        await expect(
          service.commit(id, {
            conflictResolutions: [{ rowIndex: 0, action: 'import' }],
          }),
        ).rejects.toThrow('row 0 is not a conflict')
        await expect(
          service.commit(id, {
            categoryOverrides: [
              {
                rowIndex: 9,
                categoryId: '00000000-0000-4000-8000-000000000000',
              },
            ],
          }),
        ).rejects.toThrow('row 9 does not exist')
        await expect(
          service.commit(id, {
            categoryOverrides: [
              {
                rowIndex: 1,
                categoryId: '00000000-0000-4000-8000-000000000000',
              },
            ],
          }),
        ).rejects.toBeInstanceOf(BadRequestException)
        // Nothing was committed by the failed attempts.
        expect((await service.findOne(id)).status).toBe('pending')
      })
    })

    it('applies a category chosen in the preview', async () => {
      await withFixture(
        async ({ tx, service, preview, accountId, groceries }) => {
          const { id } = await preview(FILE_A)
          await service.commit(id, {
            categoryOverrides: [{ rowIndex: 1, categoryId: groceries }],
          })
          const coffees = (await storedTransactions(tx, accountId)).filter(
            (t) => t.rawLabel === COFFEE,
          )
          expect(coffees.map((t) => [t.categoryId, t.needsReview])).toEqual(
            expect.arrayContaining([
              [groceries, false],
              [null, true],
            ]),
          )
        },
      )
    })
  })

  describe('typing an unreadable line (#433)', () => {
    /** Line 6: the second coffee of Oct 2, its date mistyped. */
    const BROKEN_COFFEE = `32/10/2026;;-3,90;;${COFFEE};`
    const typedCoffee = {
      bookingDate: '2026-10-02',
      amountCents: -390,
      rawLabel: ` ${COFFEE}  `,
    }

    it('checks a typed line with the file and imports it on commit', async () => {
      await withFixture(async ({ tx, service, preview, accountId }) => {
        const file = cicCsv(
          [...HISTORY.slice(0, 2), HISTORY[3]],
          [BROKEN_COFFEE],
        )
        const pending = await preview(file)
        expect(pending.counts).toMatchObject({ rows: 3, new: 3, issues: 1 })
        expect(pending.periodEnd).toBe('2026-10-03')

        const fixed = await service.fixLine(pending.id, 5, {
          ...typedCoffee,
          bookingDate: '2026-10-06',
        })
        expect(fixed.counts).toMatchObject({ rows: 4, new: 4, issues: 0 })
        expect(fixed.periodEnd).toBe('2026-10-06')
        expect(fixed.preview!.issues).toEqual([])
        const typed = fixed.preview!.rows.at(-1)!
        expect(typed).toMatchObject({
          index: 3,
          lineNumber: 5,
          bookingDate: '2026-10-06',
          amountCents: -390,
          rawLabel: COFFEE,
          status: 'new',
          fixedFrom: {
            lineNumber: 5,
            message: expect.stringContaining('date'),
            cells: expect.arrayContaining([
              { column: 'Date', value: '32/10/2026', field: 'date' },
            ]),
          },
        })
        expect(fixed.preview!.rows[0].fixedFrom).toBeNull()
        expect(await storedTransactions(tx, accountId)).toHaveLength(0)

        // Typed again: the line takes the new values, rows stay in file order.
        const retyped = await service.fixLine(pending.id, 5, typedCoffee)
        expect(retyped.preview!.rows.map((r) => r.lineNumber)).toEqual([
          2, 3, 4, 5,
        ])
        expect(retyped.periodEnd).toBe('2026-10-03')

        const committed = await service.commit(pending.id, {})
        expect(committed.counts).toMatchObject({ inserted: 4, issues: 0 })
        expect(await storedTransactions(tx, accountId)).toHaveLength(4)
      })
    })

    it('finds a typed line already stored, as the nth identical row of the file', async () => {
      await withFixture(async ({ service, preview }) => {
        await service.commit((await preview(FILE_A)).id, {})
        // The first coffee reads; the second one, typed, is the second
        // stored coffee (occurrence index 1), not a new row.
        const pending = await preview(
          cicCsv(HISTORY.slice(0, 2), [BROKEN_COFFEE]),
        )
        expect(statuses(pending)).toEqual(['duplicate', 'duplicate'])
        const fixed = await service.fixLine(pending.id, 4, typedCoffee)
        expect(statuses(fixed)).toEqual(['duplicate', 'duplicate', 'duplicate'])
        expect(fixed.preview!.rows[2].existing).toMatchObject({
          bookingDate: '2026-10-02',
          amountCents: -390,
        })
        expect((await service.commit(pending.id, {})).counts).toMatchObject({
          inserted: 0,
          duplicates: 3,
        })
      })
    })

    it('puts a typed line back as unreadable', async () => {
      await withFixture(async ({ service, preview }) => {
        const pending = await preview(
          cicCsv(HISTORY.slice(0, 2), [BROKEN_COFFEE]),
        )
        await service.fixLine(pending.id, 4, typedCoffee)
        const back = await service.unfixLine(pending.id, 4)
        expect(back.counts).toMatchObject({ rows: 2, issues: 1 })
        expect(back.preview!.issues).toEqual(pending.preview!.issues)
        await expect(service.unfixLine(pending.id, 4)).rejects.toBeInstanceOf(
          NotFoundException,
        )
      })
    })

    it('types only the unreadable lines of a pending import', async () => {
      await withFixture(async ({ service, preview }) => {
        const pending = await preview(
          cicCsv(HISTORY.slice(0, 2), [BROKEN_COFFEE]),
        )
        // Line 2 was read: typing it would change its dedupe hash.
        await expect(
          service.fixLine(pending.id, 2, typedCoffee),
        ).rejects.toBeInstanceOf(BadRequestException)
        await expect(
          service.fixLine(pending.id, 9, typedCoffee),
        ).rejects.toBeInstanceOf(NotFoundException)
        await expect(
          service.fixLine(pending.id, 4, { ...typedCoffee, rawLabel: '  ' }),
        ).rejects.toBeInstanceOf(BadRequestException)
        await expect(
          service.fixLine(
            '00000000-0000-4000-8000-000000000000',
            4,
            typedCoffee,
          ),
        ).rejects.toBeInstanceOf(NotFoundException)

        await service.commit(pending.id, {})
        await expect(
          service.fixLine(pending.id, 4, typedCoffee),
        ).rejects.toBeInstanceOf(ConflictException)
      })
    })
  })

  describe('history and undo', () => {
    it('lists committed and pending imports, newest first', async () => {
      await withFixture(async ({ tx, service, preview }) => {
        const first = await service.commit((await preview(FILE_A)).id, {})
        const second = await preview(FILE_B)
        await tx
          .update(importsTable)
          .set({ createdAt: new Date(Date.now() - 60_000) })
          .where(eq(importsTable.id, first.id))

        const listed = (await service.list()).filter((i) =>
          [first.id, second.id].includes(i.id),
        )
        expect(listed.map((i) => [i.id, i.status])).toEqual([
          [second.id, 'pending'],
          [first.id, 'committed'],
        ])
        expect(listed[1]).toMatchObject({
          accountName: 'Test checking',
          counts: { rows: 4, inserted: 4 },
        })
        expect(listed[0]).not.toHaveProperty('preview')

        expect((await service.findOne(second.id)).preview!.rows).toHaveLength(3)
        expect((await service.findOne(first.id)).preview).toBeNull()
      })
    })

    it('undoes exactly the transactions of one import', async () => {
      await withFixture(async ({ tx, service, preview, accountId }) => {
        const a = await service.commit((await preview(FILE_A)).id, {})
        const b = await service.commit((await preview(FILE_B)).id, {})

        await expect(service.remove(a.id)).resolves.toEqual({
          id: a.id,
          result: 'undone',
          removedTransactions: 4,
          restoredManual: 0,
        })
        const remaining = await storedTransactions(tx, accountId)
        expect(remaining).toHaveLength(2)
        expect(remaining.every((t) => t.importId === b.id)).toBe(true)
        await expect(service.findOne(a.id)).rejects.toBeInstanceOf(
          NotFoundException,
        )

        // After the undo, the same file is new again.
        expect(statuses(await preview(FILE_A))).toEqual([
          'new',
          'new',
          'new',
          'new',
        ])
      })
    })

    it('discards a pending import', async () => {
      await withFixture(async ({ service, preview }) => {
        const { id } = await preview(FILE_A)
        await expect(service.remove(id)).resolves.toEqual({
          id,
          result: 'discarded',
          removedTransactions: 0,
          restoredManual: 0,
        })
        await expect(service.commit(id, {})).rejects.toBeInstanceOf(
          NotFoundException,
        )
        await expect(service.remove(id)).rejects.toBeInstanceOf(
          NotFoundException,
        )
      })
    })
  })

  describe('standard format and import profiles (#431)', () => {
    const fixture = (name: string) =>
      readFileSync(join(__dirname, 'profiles', 'fixtures', name))

    /** Cents as a standard amount (`-3.90`), without a float. */
    const decimal = (cents: number) =>
      `${cents < 0 ? '-' : ''}${Math.trunc(Math.abs(cents) / 100)}.${String(Math.abs(cents) % 100).padStart(2, '0')}`

    /** HISTORY's rows in the standard cash format, with an unknown column. */
    function standardCsv(rows: CicRow[]): Buffer {
      const lines = rows.map(
        (r) =>
          `${r.date};${decimal(r.amountCents)};${r.label};${decimal(r.balanceCents!)};x`,
      )
      return Buffer.from(
        ['date;amount;label;balance;note', ...lines].join('\n'),
        'utf8',
      )
    }

    it('imports a standard file through preview and commit; a re-import inserts nothing', async () => {
      await withFixture(async ({ tx, service, preview, accountId }) => {
        const file = standardCsv(HISTORY.slice(0, 4))
        const first = await preview(file)
        expect(first).toMatchObject({
          source: 'standard_csv',
          profileId: null,
          profileName: null,
          counts: { rows: 4, new: 4, issues: 0 },
        })
        expect(first.preview!.ignoredColumns).toEqual(['note'])
        expect(first.preview!.continuity).toMatchObject({
          checked: true,
          ok: true,
        })
        const committed = await service.commit(first.id, {})
        expect(committed.counts).toMatchObject({ inserted: 4 })

        const again = await preview(file)
        expect(statuses(again)).toEqual([
          'duplicate',
          'duplicate',
          'duplicate',
          'duplicate',
        ])
        expect((await service.commit(again.id, {})).counts).toMatchObject({
          inserted: 0,
          duplicates: 4,
        })
        // The same rows from the CIC export are the same transactions.
        expect(statuses(await preview(FILE_A))).toEqual([
          'duplicate',
          'duplicate',
          'duplicate',
          'duplicate',
        ])
        expect(await storedTransactions(tx, accountId)).toHaveLength(4)
      })
    })

    it('refuses investment movements on a bank account and a forced wrong source', async () => {
      await withFixture(async ({ preview, accountId }) => {
        await expect(
          preview(fixture('standard-investment.csv')),
        ).rejects.toThrow('This file holds investment movements')
        await expect(
          preview(FILE_A, accountId, { source: 'standard_csv' }),
        ).rejects.toThrow(/^Not the standard format/)
        await expect(
          preview(FILE_A, accountId, { source: 'csv_profile' }),
        ).rejects.toThrow('The csv_profile source needs a profileId')
      })
    })

    it('saves a profile from an unknown file and recognises the next one', async () => {
      await withFixture(async ({ tx, service, preview }) => {
        const profiles = new ImportProfilesService({ db: tx } as never)
        const bytes = fixture('other-bank.csv')
        await expect(preview(bytes)).rejects.toThrow(/^Unrecognised CSV format/)

        const inspection = await profiles.inspect(bytes)
        expect(inspection.recognised).toBeNull()
        const { suggestion } = inspection
        const profile = await profiles.create({
          name: 'Banque fictive',
          headers: inspection.headers,
          encoding: inspection.encoding,
          delimiter: inspection.delimiter,
          decimalSeparator: suggestion.decimalSeparator,
          dateFormat: suggestion.dateFormat!,
          columns: {
            date: suggestion.columns.date!,
            label: suggestion.columns.label!,
            debit: suggestion.columns.debit,
            credit: suggestion.columns.credit,
          },
        })
        expect(profile).toMatchObject({
          target: 'cash',
          columns: {
            date: 'date operation',
            label: "libelle de l'operation",
            debit: 'debit',
            credit: 'credit',
          },
          lastUsedAt: null,
        })
        expect((await profiles.inspect(bytes)).recognised).toEqual({
          source: 'csv_profile',
          profileId: profile.id,
          profileName: 'Banque fictive',
        })

        const detail = await preview(bytes)
        expect(detail).toMatchObject({
          source: 'csv_profile',
          profileId: profile.id,
          profileName: 'Banque fictive',
          counts: { rows: 3, new: 3, issues: 1 },
        })
        expect(detail.preview!.issues).toMatchObject([
          { lineNumber: 5, message: 'Invalid or missing date' },
        ])
        expect(detail.preview!.ignoredColumns).toEqual([
          'Date valeur',
          'Catégorie banque',
        ])
        expect(detail.preview!.rows.map((r) => r.amountCents)).toEqual([
          -123456, 200000, -320,
        ])
        expect((await profiles.list())[0].lastUsedAt).not.toBeNull()

        await service.commit(detail.id, {})
        expect((await preview(bytes)).counts).toMatchObject({
          new: 0,
          duplicates: 3,
        })

        // Deleting the profile keeps the import, without its profile.
        await profiles.remove(profile.id)
        const [listed] = (await service.list()).filter(
          (i) => i.id === detail.id,
        )
        expect(listed).toMatchObject({ profileId: null, profileName: null })
        await expect(preview(bytes)).rejects.toThrow(/^Unrecognised CSV format/)
      })
    })

    it('maps a file whose columns come below the account, once (#1653)', async () => {
      await withFixture(async ({ tx, service, preview }) => {
        const profiles = new ImportProfilesService({ db: tx } as never)
        const bytes = Buffer.from(LBP_CSV, 'latin1')
        await expect(preview(bytes)).rejects.toThrow(/^Unrecognised CSV format/)
        const { headers, encoding, delimiter, suggestion } =
          await profiles.inspect(bytes)
        await profiles.create({
          name: 'Banque à en-tête',
          headers,
          encoding,
          delimiter,
          decimalSeparator: suggestion.decimalSeparator,
          dateFormat: suggestion.dateFormat!,
          columns: {
            date: suggestion.columns.date!,
            label: suggestion.columns.label!,
            amount: suggestion.columns.amount,
          },
        })
        const detail = await preview(bytes)
        expect(detail).toMatchObject({
          source: 'csv_profile',
          counts: { rows: 4, new: 4, issues: 0 },
        })
        // The account's lines are named by their numbers, stored nowhere.
        expect(JSON.stringify(detail)).not.toContain('X000')
        await service.commit(detail.id, {})
        expect((await preview(bytes)).counts).toMatchObject({
          new: 0,
          duplicates: 4,
        })
      })
    })

    it('changes a profile read with the wrong columns, then reads the file again (#433)', async () => {
      await withFixture(async ({ tx, preview }) => {
        const profiles = new ImportProfilesService({ db: tx } as never)
        const bytes = fixture('other-bank.csv')
        const inspection = await profiles.inspect(bytes)
        const { suggestion } = inspection
        const body = {
          name: 'Banque fictive',
          headers: inspection.headers,
          encoding: inspection.encoding,
          delimiter: inspection.delimiter,
          decimalSeparator: suggestion.decimalSeparator,
          dateFormat: suggestion.dateFormat!,
          columns: {
            // The value date taken for the booking date by mistake.
            date: 'Date valeur',
            label: suggestion.columns.label!,
            debit: suggestion.columns.debit,
            credit: suggestion.columns.credit,
          },
        }
        const profile = await profiles.create(body)
        const before = await preview(bytes)
        expect(before.preview!.ignoredColumns).toContain('Date opération')

        const changed = await profiles.update(profile.id, {
          ...body,
          name: 'Banque fictive (corrigé)',
          columns: { ...body.columns, date: suggestion.columns.date! },
        })
        expect(changed).toMatchObject({
          id: profile.id,
          name: 'Banque fictive (corrigé)',
          columns: { date: 'date operation' },
        })
        const after = await preview(bytes)
        expect(after.profileId).toBe(profile.id)
        expect(after.preview!.ignoredColumns).toContain('Date valeur')

        await expect(
          profiles.update(profile.id, {
            ...body,
            columns: { ...body.columns, date: 'Absente' },
          }),
        ).rejects.toBeInstanceOf(BadRequestException)
        await expect(
          profiles.update('00000000-0000-4000-8000-000000000000', body),
        ).rejects.toBeInstanceOf(NotFoundException)
      })
    })

    it('validates a new profile', async () => {
      await withFixture(async ({ tx }) => {
        const profiles = new ImportProfilesService({ db: tx } as never)
        const base = {
          name: 'Banque fictive',
          headers: ['Jour', 'Texte', 'Valeur', 'Autre'],
          encoding: 'utf-8' as const,
          delimiter: ';' as const,
          decimalSeparator: ',' as const,
          dateFormat: 'dd/mm/yyyy' as const,
          columns: { date: 'Jour', label: 'Texte', amount: 'Valeur' },
        }
        await expect(
          profiles.create({
            ...base,
            columns: { ...base.columns, amount: 'Absente' },
          }),
        ).rejects.toThrow('columns.amount is not in the header')
        await expect(
          profiles.create({
            ...base,
            columns: { ...base.columns, label: 'Jour' },
          }),
        ).rejects.toThrow('columns.label is already mapped')
        await expect(
          profiles.create({
            ...base,
            columns: { date: 'Jour', label: 'Texte', debit: 'Valeur' },
          }),
        ).rejects.toThrow('Map either an amount column')
        await expect(
          profiles.create({
            ...base,
            headers: ['Date', 'Montant', 'Libellé'],
            columns: { date: 'Date', label: 'Libellé', amount: 'Montant' },
          }),
        ).rejects.toThrow('already read without a profile')

        await profiles.create(base)
        await expect(
          profiles.create({ ...base, name: 'Encore' }),
        ).rejects.toBeInstanceOf(ConflictException)
      })
    })
  })
  describe('CIC statement PDF (#790)', () => {
    // Synthetic statement: a current account and a livret.
    const current: FixtureAccount = {
      title: 'C/C ZZ COMPTE TEST',
      openingCents: 10000,
      openingDate: '30/09/2026',
      closingDate: '31/10/2026',
      rows: [
        {
          date: '01/10/2026',
          label: ['PAIEMENT CB FAUXMARCHE', 'ZZ CARTE 0000'],
          cents: -2350,
        },
        { date: '02/10/2026', label: ['VIR SALAIRE ZZ'], cents: 150000 },
      ],
    }
    const livret: FixtureAccount = {
      title: 'LIVRET A',
      openingCents: 0,
      openingDate: '30/09/2026',
      closingDate: '31/10/2026',
      rows: [{ date: '03/10/2026', label: ['VIR DE M ZZ'], cents: 5000 }],
    }
    const pdf = cicStatementPdf([current, livret])

    it("previews the account's statement, then a re-import adds nothing", async () => {
      await withFixture(
        async ({ tx, service, preview, accountId, groceries }) => {
          const detail = await preview(pdf)
          expect(detail.source).toBe('cic_pdf')
          expect(
            detail.preview!.rows.map((row) => [row.status, row.amountCents]),
          ).toEqual([
            ['new', -2350],
            ['new', 150000],
          ])
          expect(detail.preview!.rows[0].categoryId).toBe(groceries)
          expect(detail.preview!.rows[1].balanceAfterCents).toBe(157650)
          await service.commit(detail.id, {})
          expect(await storedTransactions(tx, accountId)).toHaveLength(2)

          expect(statuses(await preview(pdf))).toEqual([
            'duplicate',
            'duplicate',
          ])
        },
      )
    })

    it('takes the livret for a savings account', async () => {
      await withFixture(async ({ tx, preview }) => {
        const [savings] = await tx
          .insert(accountsTable)
          .values({ name: 'Test livret', type: 'savings' })
          .returning()
        const detail = await preview(pdf, savings.id)
        expect(detail.preview!.rows.map((row) => row.amountCents)).toEqual([
          5000,
        ])
      })
    })

    it('refuses another PDF and a scan, naming no content', async () => {
      await withFixture(async ({ preview }) => {
        await expect(
          preview(makePdf([[{ x: 50, y: 50, text: 'Bulletin de paie ZZ' }]])),
        ).rejects.toThrow(/^Unrecognised PDF format/)
        await expect(preview(makePdf([[]]))).rejects.toThrow(/holds no text/)
      })
    })
  })

  describe('drop any PDF (#793)', () => {
    const checking: FixtureAccount = {
      title: 'C/C ZZ COMPTE TEST',
      number: '00011122201',
      openingCents: 10000,
      openingDate: '30/09/2026',
      closingDate: '31/10/2026',
      rows: [{ date: '02/10/2026', label: ['VIR SALAIRE ZZ'], cents: 150000 }],
    }
    const livret: FixtureAccount = {
      title: 'LIVRET A',
      number: '00011122202',
      openingCents: 0,
      openingDate: '30/09/2026',
      closingDate: '31/10/2026',
      rows: [
        { date: '03/10/2026', label: ['VIR DE M ZZ'], cents: 5000 },
        { date: '20/10/2026', label: ['VIR DE M ZZ'], cents: 2500 },
      ],
    }
    const both = cicStatementPdf([checking, livret])

    it('says a CIC PDF is a statement, one entry per account', async () => {
      await withFixture(async ({ tx, service, accountId }) => {
        const [savings] = await tx
          .insert(accountsTable)
          .values({ name: 'Test livret', type: 'savings' })
          .returning()
        const found = await service.identify(both)
        expect(found).toEqual({
          kind: 'bank_statement',
          statements: [
            {
              index: 0,
              accountKind: 'checking',
              accountId,
              matchedBy: 'kind',
              periodStart: '2026-10-02',
              periodEnd: '2026-10-02',
              rowCount: 1,
            },
            {
              index: 1,
              accountKind: 'savings',
              accountId: savings.id,
              matchedBy: 'kind',
              periodStart: '2026-10-03',
              periodEnd: '2026-10-20',
              rowCount: 2,
            },
          ],
        })
        // Nothing about the file is written, nor any number.
        expect(JSON.stringify(found)).not.toContain('000111222')
      })
    })

    it('sends a CIC PDF to the account its number was imported into', async () => {
      await withFixture(async ({ tx, service, accountId }) => {
        // Two current accounts: the kind alone cannot choose.
        const [other] = await tx
          .insert(accountsTable)
          .values({ name: 'Test joint', type: 'checking' })
          .returning()
        const first = await service.identify(both)
        expect(first.statements[0]).toMatchObject({
          accountId: null,
          matchedBy: null,
        })

        const detail = await service.preview({
          accountId: other.id,
          fileName: 'releve.pdf',
          buffer: both,
          statement: 0,
        })
        await service.commit(detail.id, {})
        const [stored] = await tx
          .select({ hash: accountsTable.statementNumberHash })
          .from(accountsTable)
          .where(eq(accountsTable.id, other.id))
        expect(stored.hash).toMatch(/^[0-9a-f]{64}$/)

        const next = await service.identify(both)
        expect(next.statements[0]).toMatchObject({
          accountId: other.id,
          matchedBy: 'number',
        })

        // Imported into the other account: the number moves to it.
        const again = await service.preview({
          accountId,
          fileName: 'releve.pdf',
          buffer: cicStatementPdf([
            { ...checking, rows: [{ ...checking.rows[0], cents: 1 }] },
          ]),
        })
        await service.commit(again.id, {})
        expect((await service.identify(both)).statements[0]).toMatchObject({
          accountId,
          matchedBy: 'number',
        })
      })
    })

    it('previews the statement at the index asked', async () => {
      await withFixture(async ({ tx, service }) => {
        const [savings] = await tx
          .insert(accountsTable)
          .values({ name: 'Test livret', type: 'savings' })
          .returning()
        const detail = await service.preview({
          accountId: savings.id,
          fileName: 'releve.pdf',
          buffer: both,
          statement: 1,
        })
        expect(detail.preview!.rows.map((row) => row.amountCents)).toEqual([
          5000, 2500,
        ])
        await expect(
          service.preview({
            accountId: savings.id,
            fileName: 'releve.pdf',
            buffer: both,
            statement: 2,
          }),
        ).rejects.toBeInstanceOf(BadRequestException)
      })
    })

    it('says a payslip is a payslip', async () => {
      await withFixture(async ({ service }) => {
        expect(await service.identify(makePayslipPdf())).toEqual({
          kind: 'payslip',
          statements: [],
        })
      })
    })

    it('never guesses an unknown PDF, a scan or a locked file', async () => {
      await withFixture(async ({ service }) => {
        const unknown = { kind: 'unknown', statements: [] }
        expect(
          await service.identify(
            makePdf([[{ x: 50, y: 50, text: 'Facture ZZ 0001' }]]),
          ),
        ).toEqual(unknown)
        expect(await service.identify(makePdf([[]]))).toEqual(unknown)
        // An invoice: its total and its day, to find what paid it.
        const invoice = [
          'Magasin Inventé',
          'Facture du 14 octobre 2026',
          'Total HT 356,67 €',
          'Total TTC 1 428,00 €',
        ].map((text, at) => ({ x: 50, y: 50 + at * 20, text }))
        expect(await service.identify(makePdf([invoice]))).toEqual({
          ...unknown,
          receipt: { amountCents: 142_800, day: '2026-10-14' },
        })
        // Another bank's statement: its card payments are no receipt.
        const statement = [
          'Banque Inventée',
          'Relevé de compte au 31/10/2026',
          'PAIEMENT CB MAGASIN ZZ 12,50',
          'Nouveau solde 1 204,10 €',
        ].map((text, at) => ({ x: 50, y: 50 + at * 20, text }))
        expect(await service.identify(makePdf([statement]))).toEqual(unknown)
        // Only a password opens it: said, so that nobody files it blind.
        expect(
          await service.identify(
            makePdf([[{ x: 50, y: 50, text: 'ZZ' }]], { locked: true }),
          ),
        ).toEqual({ ...unknown, locked: true })
        await expect(
          service.identify(Buffer.from('date;amount;label')),
        ).rejects.toBeInstanceOf(BadRequestException)
      })
    })
  })
})
