import { applyDecorators } from '@nestjs/common'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Transform, Type } from 'class-transformer'
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator'
import { CalendarDate } from '#/investments/calendar-date'
import { PAYSLIP_EMPLOYER_MAX } from '../payslips.schema'
import {
  PAYSLIP_LINE_GROUPS,
  PAYSLIP_LINE_LABEL_MAX,
  PAYSLIP_LINES_MAX,
  type PayslipLineGroup,
} from '../payslip-lines'
import { MONTH_PATTERN } from '#/common/calendar'

/** Highest amount on a payslip: 1 000 000 €. */
export const PAYSLIP_AMOUNT_MAX_CENTS = 100_000_000
/** Days around `paidOn` a bank row of the net paid is proposed in. */
export const PAYSLIP_LINK_DAYS = 5

const Amount = (minimum: number) =>
  applyDecorators(IsInt(), Min(minimum), Max(PAYSLIP_AMOUNT_MAX_CENTS))

/** Trims and folds runs of spaces, so « ACME  SAS » is « ACME SAS ». */
const tidy = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value,
  )

const cents = (description: string, minimum = 0) =>
  ApiProperty({
    type: 'integer',
    minimum,
    maximum: PAYSLIP_AMOUNT_MAX_CENTS,
    description,
  })

/** A rate as printed, an exact decimal: « 6.9000 ». */
const RATE_PATTERN = /^\d{1,6}(\.\d{1,4})?$/

const SignedAmount = () =>
  applyDecorators(
    IsInt(),
    Min(-PAYSLIP_AMOUNT_MAX_CENTS),
    Max(PAYSLIP_AMOUNT_MAX_CENTS),
  )

const Rate = (description: string) =>
  applyDecorators(
    ApiProperty({
      type: String,
      nullable: true,
      example: '6.9000',
      description,
    }),
    ValidateIf((_, value) => value !== null),
    IsString(),
    Matches(RATE_PATTERN, {
      message: '$property must be a decimal like 6.9000',
    }),
  )

/* ============================================================================
 * Inputs
 * ========================================================================= */

/** One printed line of a payslip (#842). */
export class PayslipLineDto {
  @ApiProperty({ enum: PAYSLIP_LINE_GROUPS, enumName: 'PayslipLineGroup' })
  @IsIn(PAYSLIP_LINE_GROUPS)
  group!: PayslipLineGroup

  @ApiProperty({
    type: String,
    minLength: 1,
    maxLength: PAYSLIP_LINE_LABEL_MAX,
  })
  @tidy()
  @IsString()
  @MinLength(1)
  @MaxLength(PAYSLIP_LINE_LABEL_MAX)
  label!: string

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: '« Base », in cents (a count × 100 for meal vouchers).',
  })
  @ValidateIf((_, value) => value !== null)
  @SignedAmount()
  baseCents!: number | null

  @Rate('The employee’s rate, percent (a unit price for meal vouchers).')
  employeeRate!: string | null

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: '« A payer » positive, « A déduire » negative.',
  })
  @ValidateIf((_, value) => value !== null)
  @SignedAmount()
  employeeCents!: number | null

  @Rate('The employer’s rate.')
  employerRate!: string | null

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: '« Charges patronales »; negative for a relief only.',
  })
  @ValidateIf((_, value) => value !== null)
  @SignedAmount()
  employerCents!: number | null
}

/** The details a PDF gives beyond the five figures (#842), all optional. */
class PayslipDetailsDto {
  @ApiPropertyOptional({
    type: [PayslipLineDto],
    description: 'The printed lines, in order; replaces them all when given.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(PAYSLIP_LINES_MAX)
  @ValidateNested({ each: true })
  @Type(() => PayslipLineDto)
  lines?: PayslipLineDto[]

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '5.3000',
    description: 'The withholding rate, percent.',
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @Matches(RATE_PATTERN)
  incomeTaxRate?: string | null

  @ApiPropertyOptional({ type: 'integer', nullable: true, minimum: 0 })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Amount(0)
  employerChargesCents?: number | null

  @ApiPropertyOptional({ type: 'integer', nullable: true, minimum: 0 })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Amount(0)
  employerCostCents?: number | null
}

/** A payslip as read on the paper (cents, ≥ 0). */
export class PayslipInputDto extends PayslipDetailsDto {
  @ApiProperty({
    type: String,
    example: '2026-11',
    description: 'Month the pay is for.',
  })
  @IsString()
  @Matches(MONTH_PATTERN, { message: '$property must be YYYY-MM' })
  payMonth!: string

  @ApiProperty({ type: String, minLength: 1, maxLength: PAYSLIP_EMPLOYER_MAX })
  @tidy()
  @IsString()
  @MinLength(1)
  @MaxLength(PAYSLIP_EMPLOYER_MAX)
  employer!: string

  @cents('« Salaire brut ».', 1)
  @Amount(1)
  grossCents!: number

  @cents('« Net à payer avant impôt sur le revenu ».')
  @Amount(0)
  netBeforeTaxCents!: number

  @cents('« Impôt sur le revenu prélevé à la source ».')
  @Amount(0)
  incomeTaxCents!: number

  @cents('« Net payé », what reaches the bank.')
  @Amount(0)
  netPaidCents!: number

  @cents('« Net imposable ».')
  @Amount(0)
  netTaxableCents!: number

  @ApiProperty({
    type: String,
    format: 'date',
    description: 'Day it was paid.',
  })
  @CalendarDate()
  paidOn!: string
}

export class CreatePayslipDto extends PayslipInputDto {
  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'The salary bank row to link, as proposed by the preview: money in of exactly the net paid.',
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  transactionId?: string | null
}

/** Every field optional; `transactionId: null` unlinks. */
export class UpdatePayslipDto extends PayslipDetailsDto {
  @ApiPropertyOptional({ type: String, example: '2026-11' })
  @IsOptional()
  @IsString()
  @Matches(MONTH_PATTERN, { message: '$property must be YYYY-MM' })
  payMonth?: string

  @ApiPropertyOptional({
    type: String,
    minLength: 1,
    maxLength: PAYSLIP_EMPLOYER_MAX,
  })
  @IsOptional()
  @tidy()
  @IsString()
  @MinLength(1)
  @MaxLength(PAYSLIP_EMPLOYER_MAX)
  employer?: string

  @ApiPropertyOptional({ type: 'integer', minimum: 1 })
  @IsOptional()
  @Amount(1)
  grossCents?: number

  @ApiPropertyOptional({ type: 'integer', minimum: 0 })
  @IsOptional()
  @Amount(0)
  netBeforeTaxCents?: number

  @ApiPropertyOptional({ type: 'integer', minimum: 0 })
  @IsOptional()
  @Amount(0)
  incomeTaxCents?: number

  @ApiPropertyOptional({ type: 'integer', minimum: 0 })
  @IsOptional()
  @Amount(0)
  netPaidCents?: number

  @ApiPropertyOptional({ type: 'integer', minimum: 0 })
  @IsOptional()
  @Amount(0)
  netTaxableCents?: number

  @ApiPropertyOptional({ type: String, format: 'date' })
  @IsOptional()
  @CalendarDate()
  paidOn?: string

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Links the salary bank row; null unlinks.',
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  transactionId?: string | null
}

export class ListPayslipsQueryDto {
  @ApiPropertyOptional({
    type: 'integer',
    example: 2026,
    description: 'Calendar year of the pay months; default: the latest one.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year?: number
}

/* ============================================================================
 * Outputs
 * ========================================================================= */

/** A bank row a payslip is, or could be, linked to. */
export class PayslipBankRowDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String, format: 'date' })
  bookingDate!: string

  @ApiProperty({ type: 'integer' })
  amountCents!: number

  @ApiProperty({
    type: String,
    description: 'The merchant, else the bank label.',
  })
  label!: string

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  accountId!: string | null
}

export class PayslipDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String, example: '2026-11' })
  payMonth!: string

  @ApiProperty({ type: String })
  employer!: string

  @ApiProperty({ type: 'integer' })
  grossCents!: number

  @ApiProperty({ type: 'integer' })
  netBeforeTaxCents!: number

  @ApiProperty({ type: 'integer' })
  incomeTaxCents!: number

  @ApiProperty({ type: 'integer' })
  netPaidCents!: number

  @ApiProperty({ type: 'integer' })
  netTaxableCents!: number

  @ApiProperty({ type: String, format: 'date' })
  paidOn!: string

  @ApiProperty({
    type: [PayslipLineDto],
    description: 'The printed lines, in order; empty when typed by hand.',
  })
  lines!: PayslipLineDto[]

  @ApiProperty({ type: String, nullable: true, example: '5.3000' })
  incomeTaxRate!: string | null

  @ApiProperty({ type: 'integer', nullable: true })
  employerChargesCents!: number | null

  @ApiProperty({ type: 'integer', nullable: true })
  employerCostCents!: number | null

  @ApiProperty({ type: PayslipBankRowDto, nullable: true })
  transaction!: PayslipBankRowDto | null

  @ApiProperty({
    type: PayslipBankRowDto,
    nullable: true,
    description:
      'Unlinked only: the bank row of the net paid within 5 days of `paidOn`, proposed, never linked without the owner.',
  })
  proposedTransaction!: PayslipBankRowDto | null
}

export class PayslipTotalsDto {
  @ApiProperty({ type: 'integer' })
  grossCents!: number

  @ApiProperty({ type: 'integer' })
  netTaxableCents!: number

  @ApiProperty({ type: 'integer' })
  netPaidCents!: number

  @ApiProperty({ type: 'integer' })
  incomeTaxCents!: number
}

/** « Mon salaire » (#791): the planned income of the `salary` category. */
export class SalaryDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'The `salary` income category: set the salary with `PUT /api/budgets/:categoryId`, end it with `DELETE`.',
  })
  categoryId!: string | null

  @ApiProperty({
    type: 'integer',
    description: 'The salary of the current month; 0 when none is set.',
  })
  currentCents!: number

  @ApiProperty({
    type: String,
    nullable: true,
    example: '2026-01',
    description: 'Month the current salary applies from.',
  })
  since!: string | null
}

export const SALARY_MONTH_STATUSES = ['match', 'gap', 'none'] as const
export type SalaryMonthStatus = (typeof SALARY_MONTH_STATUSES)[number]

/** A month of the year: the salary, its payslip and what reached the bank. */
export class SalaryMonthDto {
  @ApiProperty({ type: String, example: '2026-11' })
  month!: string

  @ApiProperty({
    type: 'integer',
    description: 'The salary set for the month; 0 when none.',
  })
  salaryCents!: number

  @ApiProperty({
    type: 'integer',
    description:
      'Income filed under the `salary` category that month (bank rows), 0 when none.',
  })
  receivedCents!: number

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  payslipId!: string | null

  @ApiProperty({
    enum: SALARY_MONTH_STATUSES,
    enumName: 'SalaryMonthStatus',
    description:
      '`match`: the salary, the payslip’s net paid and what was received agree (those known); `gap`: one differs; `none`: nothing received and no payslip.',
  })
  status!: SalaryMonthStatus
}

export class PayslipYearDto {
  @ApiProperty({ type: SalaryDto })
  salary!: SalaryDto

  @ApiProperty({
    type: [SalaryMonthDto],
    description:
      'The year’s months up to the current one, newest first: always a salary (0 when none).',
  })
  months!: SalaryMonthDto[]

  @ApiProperty({ type: 'integer', nullable: true, example: 2026 })
  year!: number | null

  @ApiProperty({
    type: 'integer',
    isArray: true,
    description: 'Years with a payslip, newest first.',
  })
  years!: number[]

  @ApiProperty({
    type: PayslipTotalsDto,
    description: 'The year’s totals: information only, never income.',
  })
  totals!: PayslipTotalsDto

  @ApiProperty({ type: [PayslipDto], description: 'Newest month first.' })
  payslips!: PayslipDto[]
}

export const PAYSLIP_WARNINGS = [
  'net_does_not_add_up',
  'lines_do_not_add_up',
  'same_month',
] as const
export type PayslipWarning = (typeof PAYSLIP_WARNINGS)[number]

export class PayslipPreviewDto {
  @ApiProperty({
    nullable: true,
    type: String,
    format: 'uuid',
    description:
      'A payslip of the same employer and month already exists: creating is refused (409), edit that one.',
  })
  existingId!: string | null

  @ApiProperty({
    enum: PAYSLIP_WARNINGS,
    enumName: 'PayslipWarning',
    isArray: true,
    description:
      '`net_does_not_add_up`: net before tax − tax ≠ net paid (deductions such as meal vouchers can explain it). `lines_do_not_add_up`: gross + the lines after it ≠ net before tax. `same_month`: another employer’s payslip for this month exists.',
  })
  warnings!: PayslipWarning[]

  @ApiProperty({ type: PayslipBankRowDto, nullable: true })
  proposedTransaction!: PayslipBankRowDto | null
}

/** A payslip PDF read on the server (#792), to check and add. */
export class PayslipPdfReadingDto {
  @ApiProperty({
    type: PayslipInputDto,
    description: 'The fields as printed; the owner checks them before adding.',
  })
  payslip!: PayslipInputDto

  @ApiProperty({
    type: PayslipPreviewDto,
    nullable: true,
    description:
      'The preview of these fields; null when they break a payslip rule (net paid above the gross…), to be corrected by hand.',
  })
  preview!: PayslipPreviewDto | null
}

/** Multipart body of `POST /payslips/read` (documentation only). */
export class ReadPayslipPdfBodyDto {
  @ApiProperty({
    type: 'string',
    format: 'binary',
    description: 'The payslip PDF, at most 5 MB.',
  })
  file!: unknown
}
