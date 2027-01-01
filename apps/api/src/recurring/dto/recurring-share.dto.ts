import { ApiProperty } from '@nestjs/swagger'
import { DATE_DOC } from './recurring-docs'

/** Who a recurring item is shared with, and how (#359). */
export class RecurringShareInfoDto {
  @ApiProperty({ type: String, format: 'uuid' })
  contactId!: string

  @ApiProperty({ type: String })
  contactName!: string

  @ApiProperty({ type: 'integer', nullable: true })
  bps!: number | null

  @ApiProperty({ type: 'integer', nullable: true })
  amountCents!: number | null

  @ApiProperty({ type: String, format: 'date', example: '2026-11-13' })
  from!: string
}

/** A person's part of a recurring item through its shared category (#1879). */
export class RecurringCategoryPartDto {
  @ApiProperty({ type: String, format: 'uuid' })
  contactId!: string

  @ApiProperty({ type: String })
  contactName!: string

  @ApiProperty({
    type: 'integer',
    description: 'Their part in basis points (4000 = 40 %).',
  })
  bps!: number

  @ApiProperty({ ...DATE_DOC, description: 'The first month shared.' })
  from!: string
}

/** Who pays a recurring item with the owner. */
export class RecurringSharingDto {
  @ApiProperty({
    type: RecurringShareInfoDto,
    nullable: true,
    description:
      'Shared with a contact (#359): each charge from `from` on gets their share, a rate (`bps`, 5000 = half) or an amount.',
  })
  share!: RecurringShareInfoDto | null

  @ApiProperty({
    type: [RecurringCategoryPartDto],
    description:
      'The people its category is shared with (#1879), whose parts its charges take. Empty when it is shared on its own (`share`) or `justForMe`.',
  })
  categoryParts!: RecurringCategoryPartDto[]

  @ApiProperty({
    type: Boolean,
    description:
      '« Juste pour moi » (#1879): its charges are left out of the sharing of their category.',
  })
  justForMe!: boolean
}
