import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Transform } from 'class-transformer'
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator'
import {
  CRYPTO_CHAINS,
  type CryptoChain,
  WALLET_KEY_ADDRESS_TYPE_CHOICES,
  type WalletKeyAddressTypeChoice,
} from '#/database/schema/domain-enums'

// The wallet keys typed with a crypto account: part of the account's
// own request, so the accounts domain owns them (#972). The crypto domain
// checks and stores them through AccountExtensions.

const WALLET_KEY_LABEL_MAX = 100
/** Long enough to recognize (and refuse) a pasted recovery phrase. */
const PUBLIC_KEY_INPUT_MAX = 500

const WALLET_KEY_CHAINS_DOC = {
  enum: CRYPTO_CHAINS,
  enumName: 'CryptoChain',
  isArray: true,
} as const

const WALLET_KEY_ADDRESS_TYPE_DOC = {
  enum: WALLET_KEY_ADDRESS_TYPE_CHOICES,
  enumName: 'WalletKeyAddressTypeChoice',
} as const

/** A public key to read a wallet from (validated and normalized by the API). */
export class WalletKeyInputDto {
  @ApiProperty({
    type: String,
    maxLength: PUBLIC_KEY_INPUT_MAX,
    description:
      'Bitcoin extended public key (xpub, ypub, zpub), Bitcoin mainnet address (1…, 3…, bc1q…, bc1p…) or EVM address (0x…). Format and checksum are checked; private keys and recovery phrases are refused.',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(PUBLIC_KEY_INPUT_MAX)
  publicKey!: string

  @ApiPropertyOptional({
    ...WALLET_KEY_CHAINS_DOC,
    description:
      'Chains to read the key on. Bitcoin keys: `bitcoin` only (default). EVM addresses: one or more EVM chains (default `ethereum`).',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(CRYPTO_CHAINS.length)
  @ArrayUnique()
  @IsIn(CRYPTO_CHAINS, { each: true })
  chains?: CryptoChain[]

  @ApiPropertyOptional({
    ...WALLET_KEY_ADDRESS_TYPE_DOC,
    description:
      'Extended keys only. `xpub`: the address type to derive (default `native_segwit`) or `detect` (first sync). `ypub` / `zpub`: their own type only.',
  })
  @IsOptional()
  @IsIn(WALLET_KEY_ADDRESS_TYPE_CHOICES)
  addressType?: WalletKeyAddressTypeChoice

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: WALLET_KEY_LABEL_MAX,
    example: 'Compte principal',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value
    const trimmed = value.trim()
    return trimmed === '' ? null : trimmed
  })
  @IsString()
  @MaxLength(WALLET_KEY_LABEL_MAX)
  label?: string | null
}
