import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Transform } from 'class-transformer'
import {
  IsBoolean,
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
import {
  CATEGORY_ICON_DOC,
  type CategoryIcon,
} from '#/categories/category-icons'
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

/** One of the user's expenses a claim noted for them may be on (#705). */
export class ExpenseGuessDto {
  @ApiProperty({ type: String, format: 'uuid' })
  transactionId!: string

  @ApiProperty({ type: String, description: 'Merchant, else bank label.' })
  label!: string

  @ApiProperty({ type: String, format: 'date' })
  bookingDate!: string

  @ApiProperty({ type: Number, description: 'Paid, positive cents.' })
  amountCents!: number

  @ApiProperty(CATEGORY_ICON_DOC)
  categoryIcon!: CategoryIcon | null

  @ApiProperty({ type: String, nullable: true })
  categoryColor!: string | null
}

/**
 * What a linked user noted as owed to the user (« X a payé pour moi »,
 * #705), not linked to one of the user's expenses yet: « Nouveau » in « On
 * me doit », with Capi's guess of the expense.
 */
export class PendingClaimDto {
  @ApiProperty({ type: String, format: 'uuid' })
  claimId!: string

  @ApiProperty({
    type: String,
    format: 'uuid',
    description: 'The user’s contact for the other.',
  })
  contactId!: string

  @ApiProperty({ type: String, description: 'The other user’s name.' })
  otherName!: string

  @ApiProperty({ type: String })
  title!: string

  @ApiProperty({ type: String, format: 'date' })
  bookedOn!: string

  @ApiProperty({ type: Number, description: 'Positive cents.' })
  amountCents!: number

  @ApiProperty({ enum: SHARED_CLAIM_STATES, enumName: 'SharedClaimState' })
  state!: SharedClaimState

  @ApiProperty({ type: String, nullable: true })
  disputeNote!: string | null

  @ApiProperty({
    type: ExpenseGuessDto,
    nullable: true,
    description: 'The likeliest expense (a week around its day), else null.',
  })
  guess!: ExpenseGuessDto | null
}

export class PendingClaimRefDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  claimId!: string
}

export class DisputePendingDto extends PendingClaimRefDto {
  @ApiProperty({ type: String, maxLength: DISPUTE_NOTE_MAX })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(DISPUTE_NOTE_MAX)
  note!: string
}

export class LinkPendingDto extends PendingClaimRefDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
    description: 'One of the user’s expenses, not split.',
  })
  @IsUUID()
  transactionId!: string

  @ApiPropertyOptional({
    type: Boolean,
    description: '« D’accord » at the same time (default true).',
  })
  @IsOptional()
  @IsBoolean()
  agree?: boolean
}
