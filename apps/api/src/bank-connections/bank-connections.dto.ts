import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator'
import {
  BANK_CONNECTION_STATES,
  type BankConnectionState,
  CONNECTED_ACCOUNT_KINDS,
  type ConnectedAccountKind,
} from '#/database/schema/domain-enums'

export class ConnectableBankDto {
  @ApiProperty({ type: String, example: 'enable_banking' })
  provider!: string

  @ApiProperty({ type: String })
  name!: string

  @ApiProperty({ type: String, description: 'ISO 3166 code.', example: 'FR' })
  country!: string

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'The longest consent the bank gives, when it says so.',
  })
  maxConsentDays!: number | null
}

export class ConnectedBankAccountDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({
    enum: CONNECTED_ACCOUNT_KINDS,
    enumName: 'ConnectedAccountKind',
  })
  kind!: ConnectedAccountKind

  @ApiProperty({ type: String, example: 'EUR' })
  currency!: string

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'The Capi account it feeds; null: none.',
  })
  accountId!: string | null

  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    description: 'The last whole day read into that account.',
  })
  lastReadOn!: string | null
}

export class BankConnectionDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String, example: 'enable_banking' })
  provider!: string

  @ApiProperty({ type: String })
  bankName!: string

  @ApiProperty({ type: String, example: 'FR' })
  bankCountry!: string

  @ApiProperty({
    enum: BANK_CONNECTION_STATES,
    enumName: 'BankConnectionState',
    description:
      '`pending`: the bank has not answered; `active`; `ended`: the consent is over, to renew.',
  })
  state!: BankConnectionState

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  validUntil!: string | null

  @ApiProperty({ type: [ConnectedBankAccountDto] })
  accounts!: ConnectedBankAccountDto[]
}

export class BankConnectionsDto {
  @ApiProperty({
    type: Boolean,
    description: 'A provider is set up on this server for this user.',
  })
  available!: boolean

  @ApiProperty({ type: [BankConnectionDto] })
  connections!: BankConnectionDto[]
}

/** Where the bank's answer is read: the web page, or the phone app. */
export const BANK_RETURNS = ['web', 'app'] as const
export type BankReturn = (typeof BANK_RETURNS)[number]

export class RenewBankConsentDto {
  @ApiPropertyOptional({
    enum: BANK_RETURNS,
    description:
      '`app`: asked from the phone app. The `state` then starts with `app.`, and the web page the bank comes back to hands it over to the app. `web` when left out.',
  })
  @IsOptional()
  @IsIn(BANK_RETURNS)
  returnTo?: BankReturn
}

export class StartBankConsentDto extends RenewBankConsentDto {
  @ApiProperty({ type: String, maxLength: 32 })
  @IsString()
  @MaxLength(32)
  provider!: string

  @ApiProperty({ type: String, maxLength: 200 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  bankName!: string

  @ApiProperty({ type: String, pattern: '^[A-Z]{2}$', example: 'FR' })
  @Matches(/^[A-Z]{2}$/)
  bankCountry!: string
}

export class BankConsentStartedDto {
  @ApiProperty({
    type: String,
    description: 'The page where the user signs in at their bank.',
  })
  url!: string
}

export class FinishBankConsentDto {
  @ApiProperty({ type: String, maxLength: 200 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  state!: string

  @ApiProperty({ type: String, maxLength: 4000 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  code!: string
}

export class FeedAccountDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'The Capi account it feeds from now on, taken from any other connection; null: none.',
  })
  @ValidateIf((dto: FeedAccountDto) => dto.accountId !== null)
  @IsUUID()
  accountId!: string | null
}

export class BankConnectionEndedDto {
  @ApiProperty({
    type: Boolean,
    description:
      'The provider ended the consent too. False: Capi forgot it and can read nothing more, but the user may also revoke it at their bank.',
  })
  consentEnded!: boolean
}
