import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsBoolean, IsIn, IsOptional } from 'class-validator'
import {
  BITCOIN_ADDRESS_TYPES,
  type BitcoinAddressType,
  CRYPTO_KEY_FAMILIES,
  type CryptoChain,
  type CryptoKeyFamily,
  CRYPTO_CHAINS,
  WALLET_KEY_ADDRESS_TYPE_CHOICES,
  type WalletKeyAddressTypeChoice,
} from '#/database/schema/domain-enums'

export { WALLET_KEY_ADDRESS_TYPE_CHOICES, type WalletKeyAddressTypeChoice }

const CHAINS_DOC = {
  enum: CRYPTO_CHAINS,
  enumName: 'CryptoChain',
  isArray: true,
} as const

const ADDRESS_TYPE_CHOICE_DOC = {
  enum: WALLET_KEY_ADDRESS_TYPE_CHOICES,
  enumName: 'WalletKeyAddressTypeChoice',
} as const

/** Kind of key as pasted: an extended public key, or a single address. */
export const WALLET_KEY_FORMATS = ['xpub', 'ypub', 'zpub', 'address'] as const
export type WalletKeyFormat = (typeof WALLET_KEY_FORMATS)[number]

/** What the last complete scan of a Bitcoin key found in one type (#268). */
export class WalletKeyScanDto {
  @ApiProperty({ enum: BITCOIN_ADDRESS_TYPES, enumName: 'BitcoinAddressType' })
  addressType!: BitcoinAddressType

  @ApiProperty({
    type: 'integer',
    description:
      'Addresses with history found in this type. 0 on an xpub: probably the wrong type.',
  })
  usedAddresses!: number

  @ApiProperty({ type: String, format: 'date-time' })
  completedAt!: Date
}

export class WalletKeyDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String, format: 'uuid' })
  accountId!: string

  @ApiProperty({ enum: CRYPTO_KEY_FAMILIES, enumName: 'CryptoKeyFamily' })
  family!: CryptoKeyFamily

  @ApiProperty({
    type: String,
    description: 'The key as stored (EVM addresses EIP-55 checksummed).',
  })
  publicKey!: string

  @ApiProperty(CHAINS_DOC)
  chains!: CryptoChain[]

  @ApiProperty({
    enum: WALLET_KEY_FORMATS,
    enumName: 'WalletKeyFormat',
    nullable: true,
    description:
      'Bitcoin keys: extended key prefix or `address`. Null for EVM addresses.',
  })
  format!: WalletKeyFormat | null

  @ApiProperty({
    enum: BITCOIN_ADDRESS_TYPES,
    enumName: 'BitcoinAddressType',
    isArray: true,
    nullable: true,
    description:
      'Bitcoin keys: address types read. Null for EVM addresses and while the type of an xpub is being detected.',
  })
  addressTypes!: BitcoinAddressType[] | null

  @ApiProperty({
    type: Boolean,
    description:
      'The address type of this xpub is detected on the next sync (none with history found yet).',
  })
  detectingAddressType!: boolean

  @ApiProperty({
    type: WalletKeyScanDto,
    isArray: true,
    description:
      'Bitcoin keys: the last complete scan of each address type read (empty until one completes, and for EVM addresses).',
  })
  scans!: WalletKeyScanDto[]

  @ApiProperty({ type: String, nullable: true })
  label!: string | null

  @ApiProperty({
    type: Boolean,
    description:
      'The owner chose « adresse au niveau 1 » (#749): a copy of the key under the server key lets the wallet sync while they are away (nightly). False: it syncs only while they are signed in.',
  })
  syncWhileAway!: boolean

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date
}

/**
 * Changes the address type of an `xpub` key, or where the key may be read
 * to sync the wallet (#749).
 */
export class UpdateWalletKeyDto {
  @ApiPropertyOptional(ADDRESS_TYPE_CHOICE_DOC)
  @IsOptional()
  @IsIn(WALLET_KEY_ADDRESS_TYPE_CHOICES)
  addressType?: WalletKeyAddressTypeChoice

  @ApiPropertyOptional({
    type: Boolean,
    description:
      'True: « adresse au niveau 1 », the wallet syncs while the owner is away. False: only while they are signed in (the key under their own key only).',
  })
  @IsOptional()
  @IsBoolean()
  syncWhileAway?: boolean
}
