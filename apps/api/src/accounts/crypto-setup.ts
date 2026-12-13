import { BadRequestException } from '@nestjs/common'
import type { SelectAccount } from '#/database/schema'
import { type PreparedWalletKey, prepareWalletKeys } from '#/crypto'
import type { CreateAccountDto } from './dto/account.dto'

/**
 * Source fields of a new account: none for other types, the source with its
 * provider (exchange) or validated keys (wallet) for a crypto account.
 */
export function cryptoSetup(dto: CreateAccountDto): {
  source: NonNullable<SelectAccount['cryptoSource']>
  provider: SelectAccount['cryptoProvider']
  keys: PreparedWalletKey[]
} | null {
  if (dto.type !== 'crypto') {
    if (
      dto.cryptoSource !== undefined ||
      dto.cryptoProvider !== undefined ||
      dto.walletKeys !== undefined
    ) {
      throw new BadRequestException(
        'Only crypto accounts have a source, a provider or wallet keys',
      )
    }
    return null
  }
  return sourceSetup(dto.cryptoSource ?? 'manual', dto)
}

/** Checks the provider and keys that go with a crypto source. */
export function sourceSetup(
  source: NonNullable<SelectAccount['cryptoSource']>,
  dto: Pick<CreateAccountDto, 'cryptoProvider' | 'walletKeys'>,
): {
  source: NonNullable<SelectAccount['cryptoSource']>
  provider: SelectAccount['cryptoProvider']
  keys: PreparedWalletKey[]
} {
  const keys = dto.walletKeys ?? []
  if (source === 'exchange' && dto.cryptoProvider === undefined) {
    throw new BadRequestException('An exchange account needs a provider')
  }
  if (source !== 'exchange' && dto.cryptoProvider !== undefined) {
    throw new BadRequestException('Only exchange accounts have a provider')
  }
  if (source === 'wallet' && keys.length === 0) {
    throw new BadRequestException('A wallet account needs a public key')
  }
  if (source !== 'wallet' && keys.length > 0) {
    throw new BadRequestException('Only wallet accounts have public keys')
  }
  return {
    source,
    provider: dto.cryptoProvider ?? null,
    keys: prepareWalletKeys(keys),
  }
}
