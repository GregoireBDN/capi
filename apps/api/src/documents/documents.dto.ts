import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import {
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator'
import { DAY_PATTERN } from '#/common/calendar'
import {
  DOCUMENT_KINDS,
  DOCUMENT_MEDIA_TYPES,
  type DocumentKind,
  type DocumentMediaType,
} from './documents.schema'

export const DOCUMENT_TITLE_MAX = 120

export class VaultStatusDto {
  @ApiProperty({
    type: Boolean,
    description: 'The vault is open for this session.',
  })
  open!: boolean

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description:
      'When it closes unless used again (5 minutes after its last use).',
  })
  openUntil!: string | null

  @ApiProperty({
    type: Boolean,
    description:
      'This session holds the data key; without it the vault cannot be opened (unlock the key first).',
  })
  keyUnlocked!: boolean

  @ApiProperty({ type: Number })
  count!: number

  @ApiProperty({ type: Number })
  usedBytes!: number

  @ApiProperty({ type: Number })
  quotaBytes!: number
}

export class DocumentDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ enum: DOCUMENT_KINDS, enumName: 'DocumentKind' })
  kind!: DocumentKind

  @ApiProperty({
    type: String,
    description: 'Empty when the document could not be decrypted.',
  })
  title!: string

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  accountId!: string | null

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  importId!: string | null

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'A receipt’s operation (#889).',
  })
  transactionId!: string | null

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'A cancellation proof’s subscription (#948).',
  })
  recurringItemId!: string | null

  @ApiProperty({
    enum: DOCUMENT_MEDIA_TYPES,
    enumName: 'DocumentMediaType',
    description:
      'A PDF, or a photo (a receipt, #889, or a cancellation proof, #948).',
  })
  mediaType!: DocumentMediaType

  @ApiProperty({ type: String, format: 'date', nullable: true })
  periodStart!: string | null

  @ApiProperty({ type: String, format: 'date', nullable: true })
  periodEnd!: string | null

  @ApiProperty({ type: Number })
  sizeBytes!: number

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: string
}

export class FiledDocumentDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({
    type: Boolean,
    description: 'The same PDF was already in the vault: nothing new kept.',
  })
  duplicate!: boolean
}

/** The text fields sent with the PDF (`file`) in the multipart body. */
export class FileDocumentFieldsDto {
  @IsIn(DOCUMENT_KINDS)
  @ApiProperty({ enum: DOCUMENT_KINDS, enumName: 'DocumentKind' })
  kind!: DocumentKind

  @IsString()
  @IsNotEmpty()
  @MaxLength(DOCUMENT_TITLE_MAX)
  @ApiProperty({ type: String, maxLength: DOCUMENT_TITLE_MAX })
  title!: string

  @IsOptional()
  @IsUUID()
  @ApiPropertyOptional({ type: String, format: 'uuid' })
  accountId?: string

  @IsOptional()
  @IsUUID()
  @ApiPropertyOptional({ type: String, format: 'uuid' })
  importId?: string

  @IsOptional()
  @IsUUID()
  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    description:
      'A receipt’s operation (#889): its receipt before, if any, stays in the vault, unlinked.',
  })
  transactionId?: string

  @IsOptional()
  @IsUUID()
  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    description:
      'A cancellation proof’s subscription (#948): its proof before, if any, stays in the vault, unlinked.',
  })
  recurringItemId?: string

  @IsOptional()
  @Matches(DAY_PATTERN, { message: '$property must be YYYY-MM-DD' })
  @IsDateString({ strict: true })
  @ApiPropertyOptional({ type: String, format: 'date' })
  periodStart?: string

  @IsOptional()
  @Matches(DAY_PATTERN, { message: '$property must be YYYY-MM-DD' })
  @IsDateString({ strict: true })
  @ApiPropertyOptional({ type: String, format: 'date' })
  periodEnd?: string
}

export class FileDocumentBodyDto extends FileDocumentFieldsDto {
  @ApiProperty({
    type: 'string',
    format: 'binary',
    description:
      'The PDF, 10 MB at most; a receipt (#889) or a cancellation proof (#948) may be a JPEG, PNG, WebP or HEIC photo.',
  })
  file!: unknown
}

export class UpdateDocumentDto {
  @IsOptional()
  @IsIn(DOCUMENT_KINDS)
  @ApiPropertyOptional({ enum: DOCUMENT_KINDS, enumName: 'DocumentKind' })
  kind?: DocumentKind

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(DOCUMENT_TITLE_MAX)
  @ApiPropertyOptional({ type: String, maxLength: DOCUMENT_TITLE_MAX })
  title?: string

  /** `null` takes it off its account. */
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  accountId?: string | null

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Matches(DAY_PATTERN, { message: '$property must be YYYY-MM-DD' })
  @IsDateString({ strict: true })
  @ApiPropertyOptional({ type: String, format: 'date', nullable: true })
  periodStart?: string | null

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Matches(DAY_PATTERN, { message: '$property must be YYYY-MM-DD' })
  @IsDateString({ strict: true })
  @ApiPropertyOptional({ type: String, format: 'date', nullable: true })
  periodEnd?: string | null
}
