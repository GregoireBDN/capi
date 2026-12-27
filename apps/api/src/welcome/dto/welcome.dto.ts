import { ApiProperty } from '@nestjs/swagger'
import { MODULE_IDS, type ModuleId } from '@capi/shared/modules'
import { CATEGORY_ICON_DOC } from '#/categories'
import type { CategoryIcon } from '#/categories'
import { PERIOD_STATUSES, type PeriodStatus } from '#/coverage'

/** One of the month's biggest categories. */
export class WelcomeCategoryDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Null for the expenses without a category.',
  })
  categoryId!: string | null

  @ApiProperty({ type: String, nullable: true })
  slug!: string | null

  @ApiProperty({ type: String, nullable: true })
  name!: string | null

  @ApiProperty({ type: String, nullable: true, example: '#d97706' })
  color!: string | null

  @ApiProperty(CATEGORY_ICON_DOC)
  icon!: CategoryIcon | null

  @ApiProperty({ type: 'integer', description: 'Positive cents.' })
  spentCents!: number
}

/** The month the welcome shows, and where its money went. */
export class WelcomeMonthDto {
  @ApiProperty({ type: String, example: '2026-11', description: 'YYYY-MM.' })
  month!: string

  @ApiProperty({
    enum: PERIOD_STATUSES,
    enumName: 'PeriodStatus',
    description:
      '`complete`: the data reaches the end of the month. `partial`: no complete month has operations yet, so this is the month the data stops in, known up to `throughDay`. Never `empty`.',
  })
  status!: PeriodStatus

  @ApiProperty({
    type: 'integer',
    nullable: true,
    example: 12,
    description:
      'Day of the month the figures go up to when `partial`, null otherwise.',
  })
  throughDay!: number | null

  @ApiProperty({
    type: 'integer',
    description:
      'Expenses of the month in cents, money out positive, refunds netted, one-offs counted. Transfers between the user’s own accounts and income never count.',
  })
  expenseCents!: number

  @ApiProperty({
    type: [WelcomeCategoryDto],
    description: 'The three biggest categories at most, biggest first.',
  })
  categories!: WelcomeCategoryDto[]

  @ApiProperty({
    type: 'integer',
    description:
      'What the other categories add up to: `expenseCents` less `categories`.',
  })
  restCents!: number
}

/** What comes back, as detected or confirmed. */
export class WelcomeRecurringDto {
  @ApiProperty({
    type: 'integer',
    description:
      'Recurring debits found (suggested or confirmed, still active, never the dismissed ones).',
  })
  count!: number

  @ApiProperty({
    type: 'integer',
    description:
      'Their cost a month in cents, positive: a yearly one counts for a twelfth, a shared one for the user’s part.',
  })
  monthlyCents!: number
}

export class WelcomeSummaryDto {
  @ApiProperty({
    type: WelcomeMonthDto,
    nullable: true,
    description: 'Null while no month has imported operations.',
  })
  month!: WelcomeMonthDto | null

  @ApiProperty({
    type: WelcomeRecurringDto,
    nullable: true,
    description:
      'Null while no recurring debit is found. The detection runs just after an import is confirmed: read again when it is null right after one.',
  })
  recurring!: WelcomeRecurringDto | null

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description:
      'Net moved to savings accounts in `month` (« Mis de côté »), in cents; negative when more was taken back. Null without a month.',
  })
  savedCents!: number | null

  @ApiProperty({
    enum: MODULE_IDS,
    enumName: 'ModuleId',
    isArray: true,
    description:
      'The needs offered on the welcome that Capi found something for, in their order there: `subscriptions` with a recurring debit, `envelopes` with money moved to savings. The others are never guessed. Computed from the operations alone, never from the modules switched on.',
  })
  suggested!: ModuleId[]
}
