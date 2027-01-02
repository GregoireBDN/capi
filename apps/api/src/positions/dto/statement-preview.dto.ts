import { ApiProperty } from '@nestjs/swagger'

const PREVIEW_LINE_STATUSES = [
  'new',
  'changed',
  'removed',
  'unchanged',
] as const
export type PreviewLineStatus = (typeof PREVIEW_LINE_STATUSES)[number]

export class PreviewLineDto {
  @ApiProperty({ type: String })
  isin!: string

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Null for an unknown security sent without a name.',
  })
  name!: string | null

  @ApiProperty({ enum: PREVIEW_LINE_STATUSES })
  status!: PreviewLineStatus

  @ApiProperty({ type: String, nullable: true })
  quantityBefore!: string | null

  @ApiProperty({ type: String, nullable: true })
  quantityAfter!: string | null

  @ApiProperty({ type: String, nullable: true })
  unitCostBefore!: string | null

  @ApiProperty({ type: String, nullable: true })
  unitCostAfter!: string | null

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'The price the line is valued at on the day, after.',
  })
  priceEur!: string | null

  @ApiProperty({
    type: Boolean,
    description: 'The statement price sent would not replace a manual one.',
  })
  priceKept!: boolean
}

/** What a statement would change (MCP `sync_security_positions`). Saves nothing. */
export class StatementPreviewDto {
  @ApiProperty({ type: String, format: 'date' })
  asOf!: string

  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    description:
      'The statement compared with: the one of that day, else the latest before it.',
  })
  comparedWith!: string | null

  @ApiProperty({ type: [PreviewLineDto] })
  lines!: PreviewLineDto[]

  @ApiProperty({ type: 'integer', nullable: true })
  cashBeforeCents!: number | null

  @ApiProperty({ type: 'integer' })
  cashAfterCents!: number

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: "The account's value that day before (stored), if any.",
  })
  valueBeforeCents!: number | null

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'From the lines after; null while a line has no price.',
  })
  valueAfterCents!: number | null

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description:
      'A typed value of that day, which keeps its day (ADR 0006 § 5).',
  })
  typedValueCents!: number | null

  @ApiProperty({
    type: [String],
    description: 'ISINs the app does not know that came without a name.',
  })
  unknownWithoutName!: string[]

  @ApiProperty({
    type: Boolean,
    description: 'Writing it would change nothing.',
  })
  unchanged!: boolean
}
