import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Transform, Type } from 'class-transformer'
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsISO8601,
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
import { CONTACT_NAME_MAX } from '../contacts.schema'

import {
  apply,
  Cents,
  CENTS,
  DATE_DOC,
  ISO_DATE,
  LINKS_MAX,
  MATCH_LABEL_MAX,
  MATCH_LABELS_MAX,
  OWED_NOTE_MAX,
  SHARES_MAX,
  trim,
  trimToNull,
} from './owed-docs'

/**
 * The owed endpoints' request bodies and queries (#973: split out of
 * `owed.dto.ts`).
 */

/** A contact named by id, or by name (created when new). */
export class ContactRefDto {
  @ApiPropertyOptional({ type: String, format: 'uuid' })
  @ValidateIf((o: ContactRefDto) => o.contactName === undefined)
  @IsUUID()
  contactId?: string

  @ApiPropertyOptional({
    type: String,
    maxLength: CONTACT_NAME_MAX,
    description:
      'Name of the contact when no id is given: an existing contact of that name (case ignored), else a new one.',
  })
  @ValidateIf((o: ContactRefDto) => o.contactId === undefined)
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(CONTACT_NAME_MAX)
  contactName?: string
}

export class ShareInputDto extends ContactRefDto {
  @ApiProperty(CENTS('What this person owes on the expense, positive cents.'))
  @apply(...Cents())
  amountCents!: number
}

export class CreateContactDto {
  @ApiProperty({ type: String, maxLength: CONTACT_NAME_MAX })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(CONTACT_NAME_MAX)
  name!: string

  @ApiPropertyOptional({
    type: [String],
    description:
      'Words of their bank labels (« CAMILLE MARTIN »), to suggest their repayments.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MATCH_LABELS_MAX)
  @IsString({ each: true })
  @MaxLength(MATCH_LABEL_MAX, { each: true })
  matchLabels?: string[]

  @ApiPropertyOptional({
    type: 'integer',
    nullable: true,
    minimum: 1,
    maximum: 31,
    description: 'Usual day of the month their repayments arrive (forecast).',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(31)
  repaymentDay?: number | null
}

export class UpdateContactDto {
  @ApiPropertyOptional({ type: String, maxLength: CONTACT_NAME_MAX })
  @ValidateIf((_o: object, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(CONTACT_NAME_MAX)
  name?: string

  @ApiPropertyOptional({ type: [String] })
  @ValidateIf((_o: object, value: unknown) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(MATCH_LABELS_MAX)
  @IsString({ each: true })
  @MaxLength(MATCH_LABEL_MAX, { each: true })
  matchLabels?: string[]

  @ApiPropertyOptional({
    type: 'integer',
    nullable: true,
    minimum: 1,
    maximum: 31,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(31)
  repaymentDay?: number | null

  @ApiPropertyOptional({
    type: Boolean,
    description:
      '« Toujours régler d’avance » (#1070): their money in, linked to nothing and matching their bank words, repays what they owe, then pays their shared charges to come ahead (this month, then next), without asking. Turning it on links their recent money in at once.',
  })
  @ValidateIf((_o: object, value: unknown) => value !== undefined)
  @IsBoolean()
  alwaysPayAhead?: boolean

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: 10000,
    description:
      'Their usual part of what the owner shares with them, in basis points (#1879). The shared categories that follow it change with it, for the expenses to come; refused (400) when the parts of one would exceed the whole.',
  })
  @ValidateIf((_o: object, value: unknown) => value !== undefined)
  @IsInt()
  @Min(1)
  @Max(10000)
  usualShareBps?: number

  @ApiPropertyOptional({
    type: Boolean,
    description: 'Archive (left out of the pickers) or bring back.',
  })
  @ValidateIf((_o: object, value: unknown) => value !== undefined)
  @IsBoolean()
  archived?: boolean
}

export class CreateSharesDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
    description: 'An expense paid from one of the owner’s accounts.',
  })
  @IsUUID()
  transactionId!: string

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    description:
      'The part of a split expense the shares reduce: required when it is split.',
  })
  @IsOptional()
  @IsUUID()
  splitId?: string

  @ApiProperty({ type: [ShareInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(SHARES_MAX)
  @ValidateNested({ each: true })
  @Type(() => ShareInputDto)
  shares!: ShareInputDto[]

  @ApiPropertyOptional({ type: String, maxLength: OWED_NOTE_MAX })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(OWED_NOTE_MAX)
  note?: string | null
}

export class ReplaceSharesDto {
  @ApiPropertyOptional({ type: String, format: 'uuid' })
  @IsOptional()
  @IsUUID()
  splitId?: string

  @ApiProperty({
    type: [ShareInputDto],
    description:
      'Everyone the expense is shared with; an empty list stops sharing it. A person left out loses their share, refused once they repaid part of it.',
  })
  @IsArray()
  @ArrayMaxSize(SHARES_MAX)
  @ValidateNested({ each: true })
  @Type(() => ShareInputDto)
  shares!: ShareInputDto[]
}

export class UpdateReceivableDto {
  @ApiPropertyOptional(CENTS('What is owed, positive cents.'))
  @ValidateIf((_o: object, value: unknown) => value !== undefined)
  @apply(...Cents())
  amountCents?: number

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: OWED_NOTE_MAX,
  })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(OWED_NOTE_MAX)
  note?: string | null
}

export class ForgiveReceivableDto {
  @ApiPropertyOptional(
    CENTS(
      'The part to let go, positive cents, at most what is left (#437). Default: everything left.',
    ),
  )
  @IsOptional()
  @apply(...Cents())
  amountCents?: number

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: OWED_NOTE_MAX,
  })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(OWED_NOTE_MAX)
  note?: string | null
}

export class CreateDebtDto extends ContactRefDto {
  @ApiProperty(CENTS('The whole bill the contact paid, positive cents.'))
  @apply(...Cents())
  billCents!: number

  @ApiProperty(
    CENTS('The owner’s part of it, positive cents, at most the bill.'),
  )
  @apply(...Cents())
  partCents!: number

  @ApiProperty({
    type: String,
    format: 'uuid',
    description: 'An expense category.',
  })
  @IsUUID()
  categoryId!: string

  @ApiPropertyOptional({
    ...DATE_DOC,
    description: 'Day of the expense; today (Europe/Paris) when omitted.',
  })
  @IsOptional()
  @Matches(ISO_DATE, { message: 'bookingDate must be YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  bookingDate?: string

  @ApiPropertyOptional({
    type: String,
    maxLength: 255,
    description: 'Label; the category name when omitted.',
  })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(255)
  label?: string | null

  @ApiPropertyOptional({ type: String, maxLength: OWED_NOTE_MAX })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(OWED_NOTE_MAX)
  note?: string | null
}

export class LinkItemDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  receivableId!: string

  @ApiProperty(CENTS('Part of the repayment for this item, positive cents.'))
  @apply(...Cents())
  amountCents!: number
}

export class LinkRepaymentDto {
  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    description:
      'The repayment transfer: incoming for what is owed to the owner, outgoing for what he owes. Omitted: « Réglé autrement » (cash, in kind), dated `paidOn`.',
  })
  @IsOptional()
  @IsUUID()
  transactionId?: string

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    description: 'The part of a split transfer: required when it is split.',
  })
  @IsOptional()
  @IsUUID()
  splitId?: string

  @ApiPropertyOptional({
    ...DATE_DOC,
    description:
      'Day it was settled, never in the future: the transfer’s booking date when one is given, else today (Europe/Paris) by default.',
  })
  @IsOptional()
  @Matches(ISO_DATE, { message: 'paidOn must be YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  paidOn?: string

  @ApiPropertyOptional({ type: String, maxLength: OWED_NOTE_MAX })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(OWED_NOTE_MAX)
  note?: string | null

  @ApiProperty({ type: [LinkItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(LINKS_MAX)
  @ValidateNested({ each: true })
  @Type(() => LinkItemDto)
  items!: LinkItemDto[]
}

export class SetRecurringShareDto extends ContactRefDto {
  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: 10000,
    description: 'Their share in basis points (5000 = half). Or `amountCents`.',
  })
  @ValidateIf((o: SetRecurringShareDto) => o.amountCents === undefined)
  @IsInt()
  @Min(1)
  @Max(10000)
  bps?: number

  @ApiPropertyOptional(
    CENTS('A fixed amount of each charge (capped at the charge). Or `bps`.'),
  )
  @ValidateIf((o: SetRecurringShareDto) => o.bps === undefined)
  @apply(...Cents())
  amountCents?: number

  @ApiPropertyOptional({
    ...DATE_DOC,
    description:
      'Charges booked from this day on get their share; the first day of the current month (Europe/Paris) by default.',
  })
  @IsOptional()
  @Matches(ISO_DATE, { message: 'from must be YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  from?: string
}

export class RepaymentOptionsQueryDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  transactionId!: string

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    description:
      'Whose open items to list; by default the contact whose bank words match the label, else the one owed the most.',
  })
  @IsOptional()
  @IsUUID()
  contactId?: string

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    description: 'The part of a split transfer.',
  })
  @IsOptional()
  @IsUUID()
  splitId?: string
}

export class ContactsQueryDto {
  @ApiPropertyOptional({
    type: Boolean,
    description: 'Include archived contacts.',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  archived?: boolean
}
