import { ApiProperty } from '@nestjs/swagger'
import type { DataExportSummary } from './summary'

/** What « Mes données » shows before the download (#548). */
export class DataExportSummaryDto implements DataExportSummary {
  @ApiProperty({ type: Number, description: 'Accounts, archived included.' })
  accounts!: number

  @ApiProperty({
    type: Number,
    description: 'Operations, entered by hand included.',
  })
  transactions!: number

  @ApiProperty({
    type: Number,
    description: 'Budget lines (targets and planned income).',
  })
  budgets!: number

  @ApiProperty({ type: Number })
  envelopes!: number

  @ApiProperty({ type: Number, description: 'Shares owed, both ways.' })
  receivables!: number

  @ApiProperty({
    type: Number,
    description:
      'Crypto holdings and the securities held in a PEA or a compte-titres.',
  })
  investments!: number

  @ApiProperty({
    type: String,
    nullable: true,
    format: 'date',
    description: "The first operation's day, null with no operation.",
  })
  since!: string | null
}
