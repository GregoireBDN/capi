import { ApiProperty } from '@nestjs/swagger'
import { ContactLinkInfoDto } from '../linked/linked.dto'
import { CENTS } from './owed-docs'

export class ContactDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String })
  name!: string

  @ApiProperty({ type: [String] })
  matchLabels!: string[]

  @ApiProperty({ type: 'integer', nullable: true })
  repaymentDay!: number | null

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  archivedAt!: Date | null

  @ApiProperty(CENTS('What they owe the owner now (open items).'))
  owedToMeCents!: number

  @ApiProperty(CENTS('What the owner owes them now (open items).'))
  iOweCents!: number

  @ApiProperty({ type: Boolean, description: '« Toujours régler d’avance ».' })
  alwaysPayAhead!: boolean

  @ApiProperty({
    type: 'integer',
    description:
      'The part a new share with them starts at, in basis points (#1879, 4000 = « 60-40 »): the one of the category last shared with them, else half.',
  })
  usualShareBps!: number

  @ApiProperty({
    type: ContactLinkInfoDto,
    nullable: true,
    description: 'Their link to a Capi user (#561), null when none.',
  })
  link!: ContactLinkInfoDto | null

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description:
      'When their photo last changed (#1227), null when none: the picture is at `GET /contacts/{id}/photo`.',
  })
  photoAt!: Date | null
}
