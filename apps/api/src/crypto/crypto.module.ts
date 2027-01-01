import { Module } from '@nestjs/common'
import { AssetPriceController } from './asset-price.controller'
import { AccountsModule } from '#/accounts'
import { AuthModule } from '#/auth'
import { NotificationsModule } from '#/notifications'
import { env } from '#/config/env'
import { CoinGeckoPriceProvider } from './coingecko.provider'
import { CryptoPricesService } from './crypto-prices.service'
import { CryptoReminders } from './crypto-reminders'
import {
  AccountHoldingsController,
  CryptoController,
} from './crypto.controller'
import { CryptoCostBasisService } from './cost-basis.service'
import { CryptoService } from './crypto.service'
import { CryptoDailyCloseService } from './daily-close/crypto-daily-close.service'
import { CryptoPriceHistoryService } from './daily-close/crypto-price-history.service'
import { CryptoPendingController } from './pending/crypto-pending.controller'
import { CryptoPendingService } from './pending/crypto-pending.service'
import { CRYPTO_PRICE_OPTIONS, type CryptoPriceOptions } from './price-provider'
import { WalletKeysController } from './wallet-keys/wallet-keys.controller'
import { WalletKeysRegistration } from './wallet-keys/wallet-keys-setup'
import { WalletKeysService } from './wallet-keys/wallet-keys.service'
import { EsploraProvider } from './wallet-sync/esplora.provider'
import { EvmRpcProvider } from './wallet-sync/evm-rpc.provider'
import { evmRpcUrls } from './wallet-sync/chains'
import {
  WALLET_SYNC_OPTIONS,
  type WalletSyncOptions,
  WalletSyncService,
} from './wallet-sync/wallet-sync.service'
import { WalletTokensController } from './wallet-sync/wallet-tokens.controller'
import { WalletTokensService } from './wallet-sync/wallet-tokens.service'
import { SECOND_MS } from '#/common/durations'

@Module({
  // AuthModule provides JwtGuard and the JwtService it depends on.
  imports: [AuthModule, AccountsModule, NotificationsModule],
  controllers: [
    AccountHoldingsController,
    AssetPriceController,
    CryptoController,
    CryptoPendingController,
    WalletKeysController,
    WalletTokensController,
  ],
  providers: [
    {
      provide: CRYPTO_PRICE_OPTIONS,
      useFactory: (): CryptoPriceOptions => ({
        provider: env.PRICE_API_ENABLED
          ? new CoinGeckoPriceProvider({ baseUrl: env.PRICE_API_URL })
          : null,
        ttlMs: env.PRICE_CACHE_TTL_SECONDS * SECOND_MS,
        // The key-less API answers a few calls a minute (#366).
        historyIntervalMs: 2_000,
      }),
    },
    {
      provide: WALLET_SYNC_OPTIONS,
      // Off (the default): no provider at all, so nothing is ever sent.
      // Read even when off, so that a malformed `EVM_RPC_URLS` stops the boot.
      useFactory: (): WalletSyncOptions => {
        const urls = evmRpcUrls(env.EVM_RPC_URLS)
        const timeoutMs = env.WALLET_SYNC_TIMEOUT_MS
        const enabled = env.WALLET_SYNC_ENABLED
        return {
          bitcoin: enabled
            ? new EsploraProvider({
                baseUrl: env.ESPLORA_URL,
                timeoutMs,
                minIntervalMs: env.ESPLORA_MIN_INTERVAL_MS,
              })
            : null,
          evm: enabled ? new EvmRpcProvider({ urls, timeoutMs }) : null,
          tokens:
            enabled && env.PRICE_API_ENABLED
              ? new CoinGeckoPriceProvider({ baseUrl: env.PRICE_API_URL })
              : null,
          intervalMs: env.WALLET_SYNC_INTERVAL_SECONDS * SECOND_MS,
        }
      },
    },
    CryptoPricesService,
    CryptoCostBasisService,
    CryptoPendingService,
    CryptoService,
    CryptoPriceHistoryService,
    CryptoDailyCloseService,
    WalletKeysRegistration,
    WalletKeysService,
    WalletSyncService,
    WalletTokensService,
    CryptoReminders,
  ],
  exports: [
    CryptoService,
    CryptoPricesService,
    CryptoDailyCloseService,
    CryptoCostBasisService,
  ],
})
export class CryptoModule {}
