import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import {
  and,
  asc,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  like,
  ne,
  notInArray,
  sql,
} from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { blindIndex } from '#/common/encryption/field-encryption'
import { textIndexFor } from '#/common/encryption/user-text'
import { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import {
  budgetsTable,
  categoriesTable,
  payslipLinesTable,
  payslipsTable,
  transactionLinesView,
  transactionsTable,
  type SelectPayslip,
} from '#/database/schema'
import { encryptedColumnName } from '#/database/schema/encrypted'
import {
  isPdf,
  pdfReadHttpError,
  PdfReadError,
  readPdfText,
} from '#/imports/pdf/pdf-text'
import {
  type CreatePayslipDto,
  type PayslipBankRowDto,
  type PayslipDto,
  type PayslipInputDto,
  type PayslipLineDto,
  PAYSLIP_LINK_DAYS,
  type PayslipPdfReadingDto,
  type PayslipPreviewDto,
  type PayslipWarning,
  type PayslipYearDto,
  type SalaryDto,
  type SalaryMonthDto,
  type UpdatePayslipDto,
} from './dto/payslip.dto'

import {
  isClarifiedPayslip,
  parsePayslipPdf,
  PayslipPdfFormatError,
} from './pdf/payslip-pdf.parser'
import { PAYSLIP_EMPLOYER_MAX } from './payslips.schema'
import { parisMonth } from '#/common/calendar'
import { labelColumns, withShownLabel } from '#/transactions/shown-label'

/** Start of the 400 message for a PDF no payslip reader knows (#792). */
export const UNRECOGNISED_PAYSLIP_MESSAGE = 'Unrecognised payslip format'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
type Executor = Db | Tx

const p = payslipsTable
const t = transactionsTable

/**
 * Whether the gross and the lines printed under it give the net before tax
 * (#842): each contribution, the mutuelle, the meal vouchers deducted.
 */
export function linesAddUp(input: {
  grossCents: number
  netBeforeTaxCents: number
  lines?: PayslipLineDto[]
}): boolean {
  const after = (input.lines ?? [])
    .filter((line) => line.group !== 'pay')
    .reduce((sum, line) => sum + (line.employeeCents ?? 0), 0)
  return input.grossCents + after === input.netBeforeTaxCents
}

const EMPLOYER_COLUMN = encryptedColumnName('payslips', 'employer')

/**
 * Keyed hash of an employer, unique per month while encrypted: under the
 * user's key when the employer is written under it (#839, `textIndexFor`),
 * else the server's blind index (#569).
 */
export function payslipEmployerHash(employer: string): string {
  return (
    textIndexFor(EMPLOYER_COLUMN, employer) ??
    blindIndex(EMPLOYER_COLUMN, employer)
  )
}

/** Both hashes an employer's payslips may carry (before and after the move). */
function employerHashes(employer: string): string[] {
  return [
    ...new Set([
      payslipEmployerHash(employer),
      blindIndex(EMPLOYER_COLUMN, employer),
    ]),
  ]
}

const bankRow = {
  id: t.id,
  bookingDate: t.bookingDate,
  amountCents: t.amountCents,
  ...labelColumns,
  accountId: t.accountId,
}

/**
 * Payslips (#791): a month's pay as written on the paper. Information only,
 * never income: the salary counts through its bank row, and nothing here
 * changes a balance, a statistic, a budget or the forecast. A bank row of
 * the net paid is proposed, never linked without the owner.
 */
@Injectable()
export class PayslipsService {
  constructor(private readonly database: DatabaseService) {}

  private get db(): Db {
    return this.database.db
  }

  async year(year?: number): Promise<PayslipYearDto> {
    const years = (
      await this.db
        .selectDistinct({ year: sql<string>`left(${p.payMonth}, 4)` })
        .from(p)
        .orderBy(desc(sql`left(${p.payMonth}, 4)`))
    ).map((row) => Number(row.year))
    const shown = year ?? years[0] ?? Number(parisMonth().slice(0, 4))
    const rows =
      shown === null
        ? []
        : await this.db
            .select()
            .from(p)
            .where(like(p.payMonth, `${shown}-%`))
            .orderBy(desc(p.payMonth), asc(p.paidOn))
    const payslips = await Promise.all(rows.map((row) => this.toDto(row)))
    const totals = {
      grossCents: 0,
      netTaxableCents: 0,
      netPaidCents: 0,
      incomeTaxCents: 0,
    }
    for (const row of rows) {
      totals.grossCents += row.grossCents
      totals.netTaxableCents += row.netTaxableCents
      totals.netPaidCents += row.netPaidCents
      totals.incomeTaxCents += row.incomeTaxCents
    }
    const salary = await this.salary(shown)
    return {
      year: shown,
      years,
      totals,
      payslips,
      salary: salary.current,
      months: salary.months(payslips),
    }
  }

  /**
   * « Mon salaire »: the planned income of the `salary` category (budgets,
   * effective-dated), and each month of `year` up to the current one with
   * what reached the bank under that category.
   */
  private async salary(year: number | null) {
    const today = parisMonth()
    const [category] = await this.db
      .select({ id: categoriesTable.id })
      .from(categoriesTable)
      .where(eq(categoriesTable.slug, 'salary'))
    const plans = category
      ? await this.db
          .select({
            from: budgetsTable.effectiveFrom,
            cents: budgetsTable.monthlyTargetCents,
          })
          .from(budgetsTable)
          .where(eq(budgetsTable.categoryId, category.id))
          .orderBy(asc(budgetsTable.effectiveFrom))
      : []
    const planFor = (month: string) => {
      let found: { from: string; cents: number | null } | null = null
      for (const plan of plans) {
        if (plan.from.slice(0, 7) <= month) found = plan
      }
      return found
    }
    const now = planFor(today)
    const current: SalaryDto = {
      categoryId: category?.id ?? null,
      currentCents: now?.cents ?? 0,
      since: now?.cents ? now.from.slice(0, 7) : null,
    }
    const shownYear = year ?? Number(today.slice(0, 4))
    const lastMonth =
      String(shownYear) === today.slice(0, 4)
        ? Number(today.slice(5, 7))
        : String(shownYear) < today.slice(0, 4)
          ? 12
          : 0
    const received = new Map<string, number>()
    if (category && lastMonth > 0) {
      const l = transactionLinesView
      const rows = await this.db
        .select({
          month: sql<string>`to_char(${l.bookingDate}, 'YYYY-MM')`,
          cents: sql<string>`sum(${l.amountCents})`,
        })
        .from(l)
        .where(
          and(
            eq(l.categoryId, category.id),
            eq(l.kind, 'income'),
            like(sql`${l.bookingDate}::text`, `${shownYear}-%`),
          ),
        )
        .groupBy(sql`to_char(${l.bookingDate}, 'YYYY-MM')`)
      for (const row of rows) received.set(row.month, Number(row.cents))
    }
    const months = (payslips: PayslipDto[]): SalaryMonthDto[] => {
      const list: SalaryMonthDto[] = []
      for (let m = lastMonth; m >= 1; m -= 1) {
        const month = `${shownYear}-${String(m).padStart(2, '0')}`
        const salaryCents = planFor(month)?.cents ?? 0
        const receivedCents = received.get(month) ?? 0
        const slips = payslips.filter((slip) => slip.payMonth === month)
        const paid = slips.reduce((sum, slip) => sum + slip.netPaidCents, 0)
        const known = [
          ...(slips.length > 0 ? [paid] : []),
          ...(receivedCents !== 0 ? [receivedCents] : []),
        ]
        list.push({
          month,
          salaryCents,
          receivedCents,
          payslipId: slips[0]?.id ?? null,
          // #842: the payslip against the bank, never against the salary
          // set by hand (0 € until set, it flagged every month).
          status:
            known.length === 0
              ? 'none'
              : known.every((cents) => cents === known[0])
                ? 'match'
                : 'gap',
        })
      }
      return list
    }
    return { current, months }
  }

  async get(id: string): Promise<PayslipDto> {
    return this.toDto(await this.find(id))
  }

  /** What creating would do; writes nothing. */
  async preview(input: PayslipInputDto): Promise<PayslipPreviewDto> {
    this.checkAmounts(input)
    const existing = await this.sameEmployerMonth(
      input.employer,
      input.payMonth,
    )
    const warnings: PayslipWarning[] = []
    if (input.netBeforeTaxCents - input.incomeTaxCents !== input.netPaidCents) {
      warnings.push('net_does_not_add_up')
    }
    if (input.lines?.length && !linesAddUp(input))
      warnings.push('lines_do_not_add_up')
    const [other] = await this.db
      .select({ id: p.id })
      .from(p)
      .where(
        and(
          eq(p.payMonth, input.payMonth),
          notInArray(p.employerHash, employerHashes(input.employer)),
        ),
      )
      .limit(1)
    if (other) warnings.push('same_month')
    return {
      existingId: existing?.id ?? null,
      warnings,
      proposedTransaction: await this.proposal(
        input.netPaidCents,
        input.paidOn,
      ),
    }
  }

  /**
   * Reads a payslip PDF on the server (#792; nothing leaves it, nothing is
   * written) and previews it. A layout no reader knows is a 400 that points
   * to Claude. The fields are returned even when they break a payslip rule,
   * for the owner to correct.
   */
  async readPdf(buffer: Buffer): Promise<PayslipPdfReadingDto> {
    if (!isPdf(buffer)) throw new BadRequestException('Not a PDF')
    let reading
    try {
      const pages = await readPdfText(buffer)
      if (!isClarifiedPayslip(pages)) {
        throw new BadRequestException(
          `${UNRECOGNISED_PAYSLIP_MESSAGE}: this payslip's layout is not read yet; give it to Claude, who fills the payslip in`,
        )
      }
      reading = parsePayslipPdf(pages)
    } catch (error) {
      // The messages name the reason or the field only, never the text.
      if (error instanceof PdfReadError) throw pdfReadHttpError(error)
      if (error instanceof PayslipPdfFormatError) {
        throw new BadRequestException(error.message)
      }
      throw error
    }
    const payslip: PayslipInputDto = {
      ...reading,
      employer: reading.employer.slice(0, PAYSLIP_EMPLOYER_MAX),
    }
    let preview: PayslipPreviewDto | null = null
    try {
      preview = await this.preview(payslip)
    } catch (error) {
      if (!(error instanceof BadRequestException)) throw error
    }
    return { payslip, preview }
  }

  async create(dto: CreatePayslipDto): Promise<PayslipDto> {
    this.checkAmounts(dto)
    if (await this.sameEmployerMonth(dto.employer, dto.payMonth)) {
      throw new ConflictException('A payslip of this employer and month exists')
    }
    if (dto.transactionId) {
      await this.checkLink(dto.transactionId, dto.netPaidCents)
    }
    const [created] = await this.db
      .insert(p)
      .values({
        incomeTaxRate: dto.incomeTaxRate ?? null,
        employerChargesCents: dto.employerChargesCents ?? null,
        employerCostCents: dto.employerCostCents ?? null,
        payMonth: dto.payMonth,
        employer: dto.employer,
        employerHash: payslipEmployerHash(dto.employer),
        grossCents: dto.grossCents,
        netBeforeTaxCents: dto.netBeforeTaxCents,
        incomeTaxCents: dto.incomeTaxCents,
        netPaidCents: dto.netPaidCents,
        netTaxableCents: dto.netTaxableCents,
        paidOn: dto.paidOn,
        transactionId: dto.transactionId ?? null,
      })
      .returning()
    await this.writeLines(created.id, dto.lines ?? [])
    return this.toDto(created)
  }

  async update(id: string, dto: UpdatePayslipDto): Promise<PayslipDto> {
    const current = await this.find(id)
    const next = {
      payMonth: dto.payMonth ?? current.payMonth,
      employer: dto.employer ?? current.employer,
      grossCents: dto.grossCents ?? current.grossCents,
      netBeforeTaxCents: dto.netBeforeTaxCents ?? current.netBeforeTaxCents,
      incomeTaxCents: dto.incomeTaxCents ?? current.incomeTaxCents,
      netPaidCents: dto.netPaidCents ?? current.netPaidCents,
      netTaxableCents: dto.netTaxableCents ?? current.netTaxableCents,
      paidOn: dto.paidOn ?? current.paidOn,
      incomeTaxRate:
        dto.incomeTaxRate === undefined
          ? current.incomeTaxRate
          : dto.incomeTaxRate,
      employerChargesCents:
        dto.employerChargesCents === undefined
          ? current.employerChargesCents
          : dto.employerChargesCents,
      employerCostCents:
        dto.employerCostCents === undefined
          ? current.employerCostCents
          : dto.employerCostCents,
    }
    this.checkAmounts({ ...next, lines: dto.lines })
    const same = await this.sameEmployerMonth(next.employer, next.payMonth)
    if (same && same.id !== id) {
      throw new ConflictException('A payslip of this employer and month exists')
    }
    let transactionId =
      dto.transactionId === undefined
        ? current.transactionId
        : dto.transactionId
    if (dto.transactionId) {
      await this.checkLink(dto.transactionId, next.netPaidCents)
    } else if (
      dto.transactionId === undefined &&
      next.netPaidCents !== current.netPaidCents
    ) {
      // A new net paid no longer matches the linked row: unlinked with it.
      transactionId = null
    }
    const [updated] = await this.db
      .update(p)
      .set({
        ...next,
        employerHash: payslipEmployerHash(next.employer),
        transactionId,
      })
      .where(eq(p.id, id))
      .returning()
    if (dto.lines !== undefined) await this.writeLines(id, dto.lines)
    return this.toDto(updated)
  }

  async remove(id: string): Promise<void> {
    const deleted = await this.db
      .delete(p)
      .where(eq(p.id, id))
      .returning({ id: p.id })
    if (deleted.length === 0) throw new NotFoundException()
  }

  /* ------------------------------------------------------------------------ */

  /** Replaces a payslip's lines, in the order given. */
  private async writeLines(payslipId: string, lines: PayslipLineDto[]) {
    await this.db
      .delete(payslipLinesTable)
      .where(eq(payslipLinesTable.payslipId, payslipId))
    if (lines.length === 0) return
    await this.db.insert(payslipLinesTable).values(
      lines.map((line, position) => ({
        payslipId,
        position,
        group: line.group,
        label: line.label,
        baseCents: line.baseCents,
        employeeRate: line.employeeRate,
        employeeCents: line.employeeCents,
        employerRate: line.employerRate,
        employerCents: line.employerCents,
      })),
    )
  }

  private async linesOf(payslipId: string): Promise<PayslipLineDto[]> {
    const rows = await this.db
      .select()
      .from(payslipLinesTable)
      .where(eq(payslipLinesTable.payslipId, payslipId))
      .orderBy(asc(payslipLinesTable.position))
    return rows.map((row) => ({
      group: row.group as PayslipLineDto['group'],
      label: row.label,
      baseCents: row.baseCents,
      employeeRate: row.employeeRate,
      employeeCents: row.employeeCents,
      employerRate: row.employerRate,
      employerCents: row.employerCents,
    }))
  }

  private async find(id: string): Promise<SelectPayslip> {
    const [row] = await this.db.select().from(p).where(eq(p.id, id))
    if (!row) throw new NotFoundException()
    return row
  }

  private async sameEmployerMonth(employer: string, payMonth: string) {
    const [row] = await this.db
      .select({ id: p.id })
      .from(p)
      .where(
        and(
          inArray(p.employerHash, employerHashes(employer)),
          eq(p.payMonth, payMonth),
        ),
      )
    return row
  }

  /** The database rules, said first as a 400 with the field. */
  private checkAmounts(input: {
    incomeTaxRate?: string | null
    employerCostCents?: number | null
    lines?: PayslipLineDto[]
    grossCents: number
    netBeforeTaxCents: number
    incomeTaxCents: number
    netPaidCents: number
    payMonth: string
    paidOn: string
  }) {
    if (input.netPaidCents > input.grossCents) {
      throw new BadRequestException('netPaidCents cannot exceed grossCents')
    }
    if (input.netBeforeTaxCents > input.grossCents) {
      throw new BadRequestException(
        'netBeforeTaxCents cannot exceed grossCents',
      )
    }
    if (input.incomeTaxCents > input.netBeforeTaxCents) {
      throw new BadRequestException(
        'incomeTaxCents cannot exceed netBeforeTaxCents',
      )
    }
    if (
      input.employerCostCents != null &&
      input.employerCostCents < input.grossCents
    ) {
      throw new BadRequestException(
        'employerCostCents cannot be below grossCents',
      )
    }
    if (input.incomeTaxRate != null && Number(input.incomeTaxRate) > 100) {
      throw new BadRequestException('incomeTaxRate is a percentage')
    }
    for (const line of input.lines ?? []) {
      if (line.employeeCents === null && line.employerCents === null) {
        throw new BadRequestException('A payslip line needs an amount')
      }
      if (
        line.employerCents !== null &&
        line.employerCents < 0 &&
        line.group !== 'relief'
      ) {
        throw new BadRequestException(
          'Only a relief line lowers the employer’s charges',
        )
      }
    }
    const [year, month] = input.payMonth.split('-').map(Number)
    const start = Date.UTC(year, month - 1, 1)
    const paid = Date.parse(`${input.paidOn}T00:00:00Z`)
    const earliest = start - 31 * 86_400_000
    const latest = Date.UTC(year, month + 2, 1)
    if (paid < earliest || paid >= latest) {
      throw new BadRequestException('paidOn must be near the pay month')
    }
  }

  private async checkLink(transactionId: string, netPaidCents: number) {
    const [row] = await this.db
      .select({ amountCents: t.amountCents })
      .from(t)
      .where(eq(t.id, transactionId))
    if (!row) throw new NotFoundException('Transaction not found')
    if (row.amountCents <= 0 || row.amountCents !== netPaidCents) {
      throw new BadRequestException(
        'The linked transaction must be money in of exactly the net paid',
      )
    }
  }

  /**
   * The bank row of the net paid within {@link PAYSLIP_LINK_DAYS} days of
   * `paidOn` not linked to another payslip, the nearest day first.
   */
  private async proposal(
    netPaidCents: number,
    paidOn: string,
    exceptPayslipId?: string,
    executor: Executor = this.db,
  ): Promise<PayslipBankRowDto | null> {
    if (netPaidCents <= 0) return null
    const taken = executor
      .select({ id: p.transactionId })
      .from(p)
      .where(
        and(
          isNotNull(p.transactionId),
          exceptPayslipId ? ne(p.id, exceptPayslipId) : undefined,
        ),
      )
    const [row] = await executor
      .select(bankRow)
      .from(t)
      .where(
        and(
          eq(t.amountCents, netPaidCents),
          gt(t.amountCents, 0),
          sql`${t.bookingDate} between ${paidOn}::date - ${PAYSLIP_LINK_DAYS}::int and ${paidOn}::date + ${PAYSLIP_LINK_DAYS}::int`,
          notInArray(t.id, taken),
        ),
      )
      .orderBy(sql`abs(${t.bookingDate} - ${paidOn}::date)`, asc(t.bookingDate))
      .limit(1)
    return row ? withShownLabel(row) : null
  }

  private async toDto(row: SelectPayslip): Promise<PayslipDto> {
    let transaction: PayslipBankRowDto | null = null
    if (row.transactionId) {
      const [linked] = await this.db
        .select(bankRow)
        .from(t)
        .where(eq(t.id, row.transactionId))
      transaction = linked ? withShownLabel(linked) : null
    }
    return {
      id: row.id,
      payMonth: row.payMonth,
      employer: row.employer,
      grossCents: row.grossCents,
      netBeforeTaxCents: row.netBeforeTaxCents,
      incomeTaxCents: row.incomeTaxCents,
      netPaidCents: row.netPaidCents,
      netTaxableCents: row.netTaxableCents,
      paidOn: row.paidOn,
      lines: await this.linesOf(row.id),
      incomeTaxRate: row.incomeTaxRate,
      employerChargesCents: row.employerChargesCents,
      employerCostCents: row.employerCostCents,
      transaction,
      proposedTransaction: transaction
        ? null
        : await this.proposal(row.netPaidCents, row.paidOn, row.id),
    }
  }
}
