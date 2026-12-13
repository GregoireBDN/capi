import { BadRequestException } from '@nestjs/common'
import type { SelectCryptoHolding } from '#/database/schema'
import { formatDecimal, parseDecimal } from '#/common/decimal'
import type { HoldingDto, WalletSyncStatusDto } from './dto/crypto.dto'
import type { WalletSyncStatus } from './wallet-sync/wallet-sync.service'

/**
 * The crypto holdings' answers and small guards (#973: split out of
 * `crypto.service.ts`).
 */

export function toHoldingDto(row: SelectCryptoHolding): HoldingDto {
  return {
    id: row.id,
    accountId: row.accountId,
    assetId: row.assetId,
    symbol: row.symbol,
    name: row.name,
    quantity: formatDecimal(parseDecimal(row.quantity)!),
    location: row.location,
    investedCents: row.investedCents,
    note: row.note,
    origin: row.origin,
  }
}

export function syncStatusDto(
  status: WalletSyncStatus | undefined,
): WalletSyncStatusDto | null {
  if (!status) return null
  return {
    enabled: status.enabled,
    syncedAt: status.syncedAt?.toISOString() ?? null,
    failedAt: status.failedAt?.toISOString() ?? null,
    failedChains: status.failedChains.map((failure) => ({
      chain: failure.chain,
      reason: failure.reason,
      retryAt: failure.retryAt?.toISOString() ?? null,
    })),
    retryAt: status.retryAt?.toISOString() ?? null,
    syncing: status.syncing,
  }
}

export const WALLET_HOLDINGS_MESSAGE = 'Wallet holdings come from the chain'

/**
 * A wallet's holdings are read on chain (#269): no line is typed by hand
 * there, and the ones typed before can only be deleted.
 */
export function assertNotWallet(account: {
  cryptoSource: string | null
}): void {
  if (account.cryptoSource === 'wallet') {
    throw new BadRequestException(WALLET_HOLDINGS_MESSAGE)
  }
}

export function isUniqueViolation(error: unknown): boolean {
  const e = error as { code?: string; cause?: { code?: string } } | null
  return e?.code === '23505' || e?.cause?.code === '23505'
}
