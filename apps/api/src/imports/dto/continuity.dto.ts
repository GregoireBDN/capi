import { ApiProperty } from '@nestjs/swagger'

export class ContinuityGapDto {
  @ApiProperty({ type: 'integer' })
  lineNumber!: number

  @ApiProperty({
    type: 'integer',
    description: 'Balance the row should have had.',
  })
  expectedCents!: number

  @ApiProperty({ type: 'integer', description: 'Balance the file gives.' })
  actualCents!: number

  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    description:
      'Missing rows are between fromDate and toDate (inclusive); null for an opening mismatch.',
  })
  fromDate!: string | null

  @ApiProperty({ type: String, format: 'date' })
  toDate!: string
}

export class ContinuityReportDto {
  @ApiProperty({
    type: Boolean,
    description: 'False when no balance could be compared.',
  })
  checked!: boolean

  @ApiProperty({
    type: Boolean,
    description: 'No gap and no opening mismatch (meaningful when checked).',
  })
  ok!: boolean

  @ApiProperty({ enum: ['ascending', 'descending', 'unknown'] })
  order!: 'ascending' | 'descending' | 'unknown'

  @ApiProperty({ type: [ContinuityGapDto] })
  gaps!: ContinuityGapDto[]

  @ApiProperty({
    type: ContinuityGapDto,
    nullable: true,
    description:
      'The first balance of the file does not follow the balance already stored for the previous day.',
  })
  openingMismatch!: ContinuityGapDto | null
}
