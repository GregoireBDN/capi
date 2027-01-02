import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { TODO_KINDS, type TodoKind } from './todos'

/**
 * One thing to do (#532). Which fields are set depends on `kind`; the others
 * are absent (see `Todo` in `todos.ts`).
 */
export class TodoDto {
  @ApiProperty({
    enum: TODO_KINDS,
    enumName: 'TodoKind',
    description:
      '`bank_consent` (a bank connection to renew, #1315), `import` (bank data stale or none yet), `close` (last month to close), `budget` (the current month has no budget), `review` (transactions to review), `capture` (payments captured on the phone, waiting in « Paiements notés », #1017), `repayment` (transfers that look like a repayment), `renewal` (a prepaid plan renewing soon), `subscriptions` (detected recurring items to confirm), `dividends` (dividends found on the titles held, to confirm, #1658), `values` (investment values to update), `balances` (« Solde seul » balances to type, #775).',
  })
  kind!: TodoKind

  @ApiPropertyOptional({
    type: String,
    format: 'date',
    nullable: true,
    description:
      '`import`: the latest day of bank data, null when there is none yet.',
  })
  dataUntil?: string | null

  @ApiPropertyOptional({
    type: 'integer',
    nullable: true,
    description: '`import`: days since `dataUntil`, null without data.',
  })
  ageDays?: number | null

  @ApiPropertyOptional({
    type: String,
    example: '2026-10',
    description: '`close`: the month to close; `budget`: the month to budget.',
  })
  month?: string

  @ApiPropertyOptional({
    type: 'integer',
    description: '`close`: accounts to update before closing.',
  })
  missing?: number

  @ApiPropertyOptional({
    type: 'integer',
    description:
      '`review`, `capture`, `repayment`, `subscriptions`, `dividends`, `values`, `balances`: how many items.',
  })
  count?: number

  @ApiPropertyOptional({
    type: String,
    description: '`repayment`: the person of the first suggestion.',
  })
  contactName?: string

  @ApiPropertyOptional({
    type: 'integer',
    description: '`repayment`: the first suggestion’s amount, in cents.',
  })
  amountCents?: number

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    description:
      '`renewal`: the recurring item; `bank_consent`: the connection.',
  })
  id?: string

  @ApiPropertyOptional({
    type: String,
    description: '`renewal`: its name; `bank_consent`: the bank’s.',
  })
  name?: string

  @ApiPropertyOptional({
    type: String,
    format: 'date',
    description: '`renewal`: the day it renews.',
  })
  renewalDate?: string

  @ApiPropertyOptional({
    type: String,
    format: 'date',
    description: '`bank_consent`: the last day of the consent.',
  })
  endsOn?: string

  @ApiPropertyOptional({
    type: Boolean,
    description: '`bank_consent`: over already, the account is not read.',
  })
  ended?: boolean
}

export class TodosDto {
  @ApiProperty({
    type: String,
    format: 'date',
    description: 'Today in Europe/Paris, the day the list is computed for.',
  })
  today!: string

  @ApiProperty({
    type: [TodoDto],
    description:
      'In the order things are done, closing the month last; empty when all is done.',
  })
  todos!: TodoDto[]
}
