import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Transform } from 'class-transformer'
import {
  IsEmail,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator'
import {
  SHARED_CLAIM_STATES,
  type SharedClaimState,
} from '#/database/schema/domain-enums'
import { CONTACT_NAME_MAX } from '../contacts.schema'
import { SHARED_TITLE_MAX } from './linked.schema'

/** Longest word sent with « Contester ». */
export const DISPUTE_NOTE_MAX = 300

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value

export const CONTACT_LINK_STATES = ['asked', 'linked'] as const
export type ContactLinkState = (typeof CONTACT_LINK_STATES)[number]

/** A contact's link to a Capi user (#561), as its owner sees it. */
export class ContactLinkInfoDto {
  @ApiProperty({
    enum: CONTACT_LINK_STATES,
    enumName: 'ContactLinkState',
    description:
      '`asked`: waiting for the other to accept; `linked`: both accepted.',
  })
  state!: ContactLinkState

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'The email asked, for the one who asked.',
  })
  email!: string | null

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'The other user’s name, once linked.',
  })
  userName!: string | null
}

/** A request to link, addressed to the signed-in user. */
export class IncomingLinkDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String, description: 'Name of the one who asks.' })
  fromName!: string

  @ApiProperty({ type: String, format: 'date-time' })
  askedAt!: Date
}

export class AskLinkDto {
  @ApiProperty({ type: String, format: 'email', maxLength: 255 })
  @Transform(trim)
  @IsEmail()
  @MaxLength(255)
  email!: string
}

export class AcceptLinkDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  linkId!: string

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    description: 'The user’s own contact for the one who asked.',
  })
  @IsOptional()
  @IsUUID()
  contactId?: string

  @ApiPropertyOptional({
    type: String,
    maxLength: CONTACT_NAME_MAX,
    description: 'Or a new contact, by name.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(CONTACT_NAME_MAX)
  contactName?: string
}

export class DeclineLinkDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  linkId!: string
}

export class DisputeClaimDto {
  @ApiProperty({ type: String, maxLength: DISPUTE_NOTE_MAX })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(DISPUTE_NOTE_MAX)
  note!: string
}

export class SharedTitleDto {
  @ApiProperty({ type: String, maxLength: SHARED_TITLE_MAX })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(SHARED_TITLE_MAX)
  title!: string
}

/** What a receivable shares with a linked user (#561). */
export class SharedClaimInfoDto {
  @ApiProperty({
    enum: ['me', 'them'],
    description:
      '`me`: the user noted it, the other owes it; `them`: the other noted it.',
  })
  notedBy!: 'me' | 'them'

  @ApiProperty({ type: String, description: 'The other user’s name.' })
  otherName!: string

  @ApiProperty({
    type: String,
    description: 'The title the one who owes reads.',
  })
  title!: string

  @ApiProperty({
    enum: SHARED_CLAIM_STATES,
    enumName: 'SharedClaimState',
    description:
      '`new` (« Nouveau » / « envoyé »), `accepted` (« vu »), `disputed` (« contesté »).',
  })
  state!: SharedClaimState

  @ApiProperty({ type: String, nullable: true })
  disputeNote!: string | null

  @ApiProperty({
    type: Boolean,
    description: 'The one who noted it removed it.',
  })
  removed!: boolean
}
