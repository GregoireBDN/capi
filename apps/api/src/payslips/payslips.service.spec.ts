import { asSpecOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { eq, sql } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { createDeflate } from 'node:zlib'
import { BadRequestException } from '@nestjs/common'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { makePdfWithStream } from '#/imports/testing/make-pdf'
import * as schema from '#/database/schema'
import {
  accountsTable,
  budgetsTable,
  categoriesTable,
  payslipLinesTable,
  payslipsTable,
  transactionsTable,
  type InsertPayslip,
} from '#/database/schema'
import { bankRows } from '#/transactions/testing/bank-rows'
import type { CreatePayslipDto } from './dto/payslip.dto'
import { makePayslipPdf } from './testing/payslip-pdf-fixture'
import { payslipEmployerHash, PayslipsService } from './payslips.service'

/**
 * Payslips (#791) against the test database: every test runs in a
 * transaction that is rolled back. Synthetic amounts and employers only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')

const NOVEMBER: CreatePayslipDto = {
  payMonth: '2026-11',
  employer: 'Employeur Fictif SAS',
  grossCents: 300_000,
  netBeforeTaxCents: 235_000,
  incomeTaxCents: 15_000,
  netPaidCents: 220_000,
  netTaxableCents: 245_000,
  paidOn: '2026-11-28',
}

interface Fixture {
  tx: Tx
  service: PayslipsService
  accountId: string
  /** A bank row of `amountCents` booked on `day`. */
  bank: (amountCents: number, day: string, manual?: boolean) => Promise<string>
}

describe.skipIf(!process.env.DATABASE_URL)('payslips (#791)', () => {
  let client: postgres.Sql
  let db: Db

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
        const service = new PayslipsService({ db: tx } as never)
        const [account] = await tx
          .insert(accountsTable)
          .values({ name: 'Courant fictif', type: 'checking' })
          .returning({ id: accountsTable.id })
        let n = 0
        const bank = async (
          amountCents: number,
          day: string,
          manual = false,
        ) => {
          n += 1
          const [row] = await tx
            .insert(transactionsTable)
            .values(
              await bankRows(tx, {
                accountId: account.id,
                bookingDate: day,
                amountCents,
                rawLabel: 'VIR SALAIRE FICTIF',
                kind: amountCents > 0 ? 'income' : 'expense',
                dedupeHash: `payslip-test-${n}`,
                manual,
              }),
            )
            .returning({ id: transactionsTable.id })
          return row.id
        }
        await fn({ tx, service, accountId: account.id, bank })
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  /** `write` fails on `constraint` (or a trigger's check), in a savepoint. */
  async function refused(
    tx: Tx,
    constraint: string | null,
    write: (nested: Tx) => Promise<unknown>,
  ) {
    await expect(
      tx.transaction(async (nested) => {
        await write(nested)
      }),
    ).rejects.toMatchObject({
      cause: constraint ? { constraint_name: constraint } : { code: '23514' },
    })
  }

  const row = (overrides: Partial<InsertPayslip> = {}): InsertPayslip => ({
    ...NOVEMBER,
    employerHash: payslipEmployerHash(NOVEMBER.employer),
    ...overrides,
  })

  describe('database rules', () => {
    it.each([
      ['payslips_pay_month_format', { payMonth: '2026-13' }],
      [
        'payslips_gross_positive',
        {
          grossCents: 0,
          netPaidCents: 0,
          netBeforeTaxCents: 0,
          incomeTaxCents: 0,
        },
      ],
      ['payslips_amounts_not_negative', { netTaxableCents: -1 }],
      ['payslips_net_within_gross', { netPaidCents: 300_001 }],
      ['payslips_net_within_gross', { netBeforeTaxCents: 300_001 }],
      ['payslips_tax_within_net', { incomeTaxCents: 235_001 }],
      ['payslips_paid_near_month', { paidOn: '2026-09-30' }],
      ['payslips_paid_near_month', { paidOn: '2027-02-01' }],
    ] as const)('refuses %s', async (constraint, overrides) => {
      await inRollback(async ({ tx }) => {
        await refused(tx, constraint, (nested) =>
          nested.insert(payslipsTable).values(row(overrides)),
        )
      })
    })

    it('keeps one payslip per employer and month', async () => {
      await inRollback(async ({ tx }) => {
        await tx.insert(payslipsTable).values(row())
        await refused(tx, 'payslips_employer_month_unique', (nested) =>
          nested.insert(payslipsTable).values(row({ grossCents: 310_000 })),
        )
        // Another employer the same month is fine.
        await tx.insert(payslipsTable).values(
          row({
            employer: 'Autre Employeur',
            employerHash: payslipEmployerHash('Autre Employeur'),
          }),
        )
      })
    })

    it('stores the employer encrypted only', async () => {
      await inRollback(async ({ tx }) => {
        await refused(tx, 'payslips_employer_encrypted', (nested) =>
          nested.execute(
            sql`insert into payslips (pay_month, employer, employer_hash, gross_cents, net_before_tax_cents, income_tax_cents, net_paid_cents, net_taxable_cents, paid_on)
                values ('2026-11', 'en clair', ${'0'.repeat(64)}, 1, 0, 0, 0, 0, '2026-11-28')`,
          ),
        )
      })
    })

    it('links only a bank row of the net paid, once', async () => {
      await inRollback(async ({ tx, bank }) => {
        const out = await bank(-220_000, '2026-11-28')
        const other = await bank(219_999, '2026-11-28')
        const pay = await bank(220_000, '2026-11-28')
        await refused(tx, null, (nested) =>
          nested.insert(payslipsTable).values(row({ transactionId: out })),
        )
        await refused(tx, null, (nested) =>
          nested.insert(payslipsTable).values(row({ transactionId: other })),
        )
        await tx.insert(payslipsTable).values(row({ transactionId: pay }))
        await refused(tx, 'payslips_transaction_unique', (nested) =>
          nested.insert(payslipsTable).values(
            row({
              employer: 'Autre Employeur',
              employerHash: payslipEmployerHash('Autre Employeur'),
              transactionId: pay,
            }),
          ),
        )
      })
    })

    it('unlinks when the bank row is deleted or its amount changes', async () => {
      await inRollback(async ({ tx, bank }) => {
        // Only a row entered by hand changes amount (a bank row keeps it).
        const first = await bank(220_000, '2026-11-28', true)
        const [created] = await tx
          .insert(payslipsTable)
          .values(row({ transactionId: first }))
          .returning({ id: payslipsTable.id })
        await tx
          .update(transactionsTable)
          .set({ amountCents: 220_100 })
          .where(eq(transactionsTable.id, first))
        const [afterEdit] = await tx
          .select({ transactionId: payslipsTable.transactionId })
          .from(payslipsTable)
          .where(eq(payslipsTable.id, created.id))
        expect(afterEdit.transactionId).toBeNull()

        const second = await bank(220_000, '2026-11-27')
        await tx
          .update(payslipsTable)
          .set({ transactionId: second })
          .where(eq(payslipsTable.id, created.id))
        await tx
          .delete(transactionsTable)
          .where(eq(transactionsTable.id, second))
        const [afterDelete] = await tx
          .select({ transactionId: payslipsTable.transactionId })
          .from(payslipsTable)
          .where(eq(payslipsTable.id, created.id))
        expect(afterDelete.transactionId).toBeNull()
      })
    })
  })

  describe('service', () => {
    it('previews without writing, proposing the nearest bank row of the net paid', async () => {
      await inRollback(async ({ tx, service, bank }) => {
        await bank(220_000, '2026-11-20') // 8 days off: not proposed
        const near = await bank(220_000, '2026-11-30')
        await bank(-220_000, '2026-11-28') // money out: never
        const preview = await service.preview(NOVEMBER)
        expect(
          (await service.preview({ ...NOVEMBER, incomeTaxCents: 14_000 }))
            .warnings,
        ).toEqual(['net_does_not_add_up'])
        expect(preview).toMatchObject({
          existingId: null,
          warnings: [],
          proposedTransaction: { id: near, amountCents: 220_000 },
        })
        expect(await tx.select().from(payslipsTable)).toEqual([])
      })
    })

    it('never links silently, and links what the owner confirms', async () => {
      await inRollback(async ({ service, bank }) => {
        const pay = await bank(220_000, '2026-11-28')
        const created = await service.create(NOVEMBER)
        expect(created.transaction).toBeNull()
        expect(created.proposedTransaction?.id).toBe(pay)
        const linked = await service.update(created.id, { transactionId: pay })
        expect(linked.transaction?.id).toBe(pay)
        expect(linked.proposedTransaction).toBeNull()
        // Taken: not proposed to another payslip.
        const december = await service.create({
          ...NOVEMBER,
          employer: 'Autre Employeur',
        })
        expect(december.proposedTransaction).toBeNull()
      })
    })

    it('refuses a second payslip of the same employer and month', async () => {
      await inRollback(async ({ service }) => {
        const created = await service.create(NOVEMBER)
        expect((await service.preview(NOVEMBER)).existingId).toBe(created.id)
        await expect(service.create(NOVEMBER)).rejects.toThrow(/exists/)
      })
    })

    it('unlinks when a new net paid no longer matches', async () => {
      await inRollback(async ({ service, bank }) => {
        const pay = await bank(220_000, '2026-11-28')
        const created = await service.create({
          ...NOVEMBER,
          transactionId: pay,
        })
        expect(created.transaction?.id).toBe(pay)
        const changed = await service.update(created.id, {
          netPaidCents: 219_000,
        })
        expect(changed.transaction).toBeNull()
      })
    })

    it('sums a year, newest month first', async () => {
      await inRollback(async ({ service }) => {
        await service.create(NOVEMBER)
        await service.create({
          ...NOVEMBER,
          payMonth: '2026-10',
          paidOn: '2026-10-29',
        })
        await service.create({
          ...NOVEMBER,
          payMonth: '2025-12',
          paidOn: '2025-12-29',
        })
        const year = await service.year()
        expect(year.year).toBe(2026)
        expect(year.years).toEqual([2026, 2025])
        expect(year.payslips.map((p) => p.payMonth)).toEqual([
          '2026-11',
          '2026-10',
        ])
        expect(year.totals).toEqual({
          grossCents: 600_000,
          netTaxableCents: 490_000,
          netPaidCents: 440_000,
          incomeTaxCents: 30_000,
        })
        expect(year.payslips[0].employer).toBe('Employeur Fictif SAS')
      })
    })

    it('gives every month a salary, 0 when none, and says where the payslip and the bank differ', async () => {
      await inRollback(async ({ tx, service, bank }) => {
        const [salary] = await tx
          .insert(categoriesTable)
          .values({ slug: 'salary', name: 'Salaire', kind: 'income' })
          .returning({ id: categoriesTable.id })
        const empty = await service.year(2026)
        expect(empty.salary).toEqual({
          categoryId: salary.id,
          currentCents: 0,
          since: null,
        })
        expect(empty.months.every((m) => m.salaryCents === 0)).toBe(true)
        await tx.insert(budgetsTable).values({
          categoryId: salary.id,
          effectiveFrom: '2026-01-01',
          monthlyTargetCents: 220_000,
        })
        const pay = await bank(220_000, '2026-11-28')
        await tx
          .update(transactionsTable)
          .set({ categoryId: salary.id })
          .where(eq(transactionsTable.id, pay))
        await service.create({ ...NOVEMBER, transactionId: pay })
        await service.create({
          ...NOVEMBER,
          payMonth: '2026-10',
          paidOn: '2026-10-29',
          netPaidCents: 230_000,
          netBeforeTaxCents: 245_000,
        })
        const october = await bank(225_000, '2026-10-29')
        await tx
          .update(transactionsTable)
          .set({ categoryId: salary.id })
          .where(eq(transactionsTable.id, october))
        // #842: a payslip alone agrees with itself, whatever the salary set.
        await service.create({
          ...NOVEMBER,
          payMonth: '2026-08',
          paidOn: '2026-08-28',
          netPaidCents: 199_000,
          netBeforeTaxCents: 214_000,
        })
        const year = await service.year(2026)
        expect(year.salary).toMatchObject({
          currentCents: 220_000,
          since: '2026-01',
        })
        const byMonth = new Map(year.months.map((m) => [m.month, m]))
        expect(byMonth.get('2026-11')).toMatchObject({
          salaryCents: 220_000,
          receivedCents: 220_000,
          status: 'match',
        })
        expect(byMonth.get('2026-10')?.status).toBe('gap')
        expect(byMonth.get('2026-09')?.status).toBe('none')
        expect(byMonth.get('2026-08')?.status).toBe('match')
        expect(year.months[year.months.length - 1].month).toBe('2026-01')
      })
    })

    it('never changes income or statistics', async () => {
      await inRollback(async ({ tx, service, bank }) => {
        const pay = await bank(220_000, '2026-11-28')
        const income = async () => {
          const [{ cents }] = await tx.execute<{ cents: string | null }>(
            sql`select sum(amount_cents)::text as cents from transaction_lines where kind = 'income'`,
          )
          return cents
        }
        const before = await income()
        await service.create({ ...NOVEMBER, transactionId: pay })
        await service.create({ ...NOVEMBER, employer: 'Autre Employeur' })
        expect(await income()).toBe(before)
      })
    })
  })
  describe('the printed lines (#842)', () => {
    const LINES: CreatePayslipDto['lines'] = [
      {
        group: 'pay',
        label: 'Salaire de base',
        baseCents: null,
        employeeRate: null,
        employeeCents: 300_000,
        employerRate: null,
        employerCents: null,
      },
      {
        group: 'retirement',
        label: 'Retraite fictive',
        baseCents: 300_000,
        employeeRate: '6.9000',
        employeeCents: -20_700,
        employerRate: '8.5500',
        employerCents: 25_650,
      },
      {
        group: 'mutual',
        label: 'Complémentaire - Santé',
        baseCents: null,
        employeeRate: null,
        employeeCents: -3_000,
        employerRate: null,
        employerCents: 3_000,
      },
      {
        group: 'csg',
        label: 'CSG fictive',
        baseCents: 294_750,
        employeeRate: '9.7000',
        employeeCents: -32_300,
        employerRate: null,
        employerCents: null,
      },
      {
        group: 'relief',
        label: 'Exonérations',
        baseCents: null,
        employeeRate: null,
        employeeCents: null,
        employerRate: null,
        employerCents: -10_000,
      },
      {
        group: 'meal_vouchers',
        label: 'Titres-restaurant',
        baseCents: 2_000,
        employeeRate: '4.5000',
        employeeCents: -9_000,
        employerRate: '4.5000',
        employerCents: 9_000,
      },
    ]

    it('keeps the lines in order with the payslip, replaces and deletes them with it', async () => {
      await inRollback(async ({ tx, service }) => {
        const created = await service.create({
          ...NOVEMBER,
          lines: LINES,
          incomeTaxRate: '6.3800',
          employerChargesCents: 27_650,
          employerCostCents: 327_650,
        })
        expect(created.lines).toEqual(LINES)
        expect(created).toMatchObject({
          incomeTaxRate: '6.3800',
          employerChargesCents: 27_650,
          employerCostCents: 327_650,
        })
        const preview = await service.preview({ ...NOVEMBER, lines: LINES })
        expect(preview.warnings).not.toContain('lines_do_not_add_up')

        // Changing the figures only keeps the lines; new lines replace them.
        const same = await service.update(created.id, {
          netTaxableCents: 246_000,
        })
        expect(same.lines).toHaveLength(LINES!.length)
        const fewer = await service.update(created.id, {
          lines: LINES!.slice(0, 2),
        })
        expect(fewer.lines).toEqual(LINES!.slice(0, 2))

        await service.remove(created.id)
        expect(await tx.select().from(payslipLinesTable)).toEqual([])
      })
    })

    it('says when the lines do not give the net before tax', async () => {
      await inRollback(async ({ service }) => {
        const preview = await service.preview({
          ...NOVEMBER,
          lines: LINES!.slice(0, 3),
        })
        expect(preview.warnings).toContain('lines_do_not_add_up')
      })
    })

    it('refuses a charge below zero that is not a relief', async () => {
      await inRollback(async ({ service }) => {
        await expect(
          service.create({
            ...NOVEMBER,
            lines: [{ ...LINES![1], employerCents: -1 }],
          }),
        ).rejects.toThrow('relief')
      })
    })

    describe('database rules', () => {
      const lineRow = (
        payslipId: string,
        overrides: Record<string, unknown> = {},
      ) => ({
        payslipId,
        position: 0,
        group: 'retirement',
        label: 'Retraite fictive',
        employeeCents: -100,
        ...overrides,
      })

      it.each([
        ['payslip_lines_position_not_negative', { position: -1 }],
        ['payslip_lines_group_known', { group: 'bonus' }],
        ['payslip_lines_label_not_blank', { label: '  ' }],
        [
          'payslip_lines_has_amount',
          { employeeCents: null, employerCents: null },
        ],
        ['payslip_lines_employer_negative_only_relief', { employerCents: -1 }],
        ['payslip_lines_rates_not_negative', { employeeRate: '-1.0000' }],
      ] as const)('refuses %s', async (constraint, overrides) => {
        await inRollback(async ({ tx }) => {
          const [slip] = await tx
            .insert(payslipsTable)
            .values(row())
            .returning()
          await refused(tx, constraint, (nested) =>
            nested
              .insert(payslipLinesTable)
              .values(lineRow(slip.id, overrides) as never),
          )
        })
      })

      it('keeps one line per position', async () => {
        await inRollback(async ({ tx }) => {
          const [slip] = await tx
            .insert(payslipsTable)
            .values(row())
            .returning()
          await tx.insert(payslipLinesTable).values(lineRow(slip.id) as never)
          await refused(tx, 'payslip_lines_position_unique', (nested) =>
            nested.insert(payslipLinesTable).values(lineRow(slip.id) as never),
          )
        })
      })

      it('lets a relief lower the charges', async () => {
        await inRollback(async ({ tx }) => {
          const [slip] = await tx
            .insert(payslipsTable)
            .values(row())
            .returning()
          await tx
            .insert(payslipLinesTable)
            .values(
              lineRow(slip.id, {
                group: 'relief',
                employeeCents: null,
                employerCents: -500,
              }) as never,
            )
        })
      })

      it.each([
        ['payslips_income_tax_rate_percent', { incomeTaxRate: '100.5000' }],
        ['payslips_employer_cost_covers_gross', { employerCostCents: 299_999 }],
      ] as const)('refuses %s', async (constraint, overrides) => {
        await inRollback(async ({ tx }) => {
          await refused(tx, constraint, (nested) =>
            nested.insert(payslipsTable).values(row(overrides)),
          )
        })
      })
    })
  })

  describe('reading a payslip PDF (#792)', () => {
    it('reads the fields, previews them and writes nothing', async () => {
      await inRollback(async ({ tx, service, bank }) => {
        const pay = await bank(231_340, '2026-03-31')
        const result = await service.readPdf(makePayslipPdf())
        expect(result.payslip).toMatchObject({
          payMonth: '2026-03',
          employer: 'ACME CONSEIL',
          grossCents: 321_045,
          netBeforeTaxCents: 242_581,
          incomeTaxCents: 11_241,
          netPaidCents: 231_340,
          netTaxableCents: 260_133,
          paidOn: '2026-03-31',
          incomeTaxRate: '4.5000',
          employerChargesCents: 88_251,
          employerCostCents: 409_296,
        })
        expect(result.payslip.lines).toHaveLength(10)
        expect(result.preview).toMatchObject({
          existingId: null,
          warnings: [],
          proposedTransaction: { id: pay },
        })
        expect(await tx.select().from(payslipsTable)).toEqual([])
      })
    })

    it('flags a payslip whose sums do not add up', async () => {
      await inRollback(async ({ service }) => {
        const result = await service.readPdf(
          makePayslipPdf({ netPaid: '2 300.00' }),
        )
        expect(result.preview?.warnings).toContain('net_does_not_add_up')
        expect(result.preview?.warnings).not.toContain('lines_do_not_add_up')
        const lines = await service.readPdf(
          makePayslipPdf({ netBeforeTax: '2 400.00' }),
        )
        expect(lines.preview?.warnings).toContain('lines_do_not_add_up')
      })
    })

    it('returns fields that break a payslip rule without a preview', async () => {
      await inRollback(async ({ service }) => {
        const result = await service.readPdf(
          makePayslipPdf({ netPaid: '9 999.99' }),
        )
        expect(result.payslip.netPaidCents).toBe(999_999)
        expect(result.preview).toBeNull()
      })
    })

    it('refuses an unknown layout with the hint to go through Claude', async () => {
      await inRollback(async ({ service }) => {
        await expect(
          service.readPdf(makePayslipPdf({ without: 'index' })),
        ).rejects.toThrow(/Unrecognised payslip format.*Claude/)
      })
    })

    it('refuses a file that is not a PDF', async () => {
      await inRollback(async ({ service }) => {
        await expect(
          service.readPdf(Buffer.from('Date;Libellé\n')),
        ).rejects.toThrow('Not a PDF')
      })
    })

    it('answers 400 to a PDF that inflates to 200 MB (#820)', async () => {
      await inRollback(async ({ service }) => {
        // Built by chunks: 200 MB of zeros, about 200 KB deflated.
        const deflate = createDeflate({ level: 9 })
        const chunks: Buffer[] = []
        deflate.on('data', (chunk: Buffer) => chunks.push(chunk))
        const block = Buffer.alloc(1024 * 1024)
        for (let i = 0; i < 200; i++) deflate.write(block)
        await new Promise((resolve) => deflate.end(resolve))
        const bomb = makePdfWithStream(Buffer.concat(chunks), ['/FlateDecode'])
        const error = await service.readPdf(bomb).catch((e: unknown) => e)
        expect(error).toBeInstanceOf(BadRequestException)
        expect((error as BadRequestException).message).toBe(
          'The PDF is too heavy to be read',
        )
      })
    })
  })
})
