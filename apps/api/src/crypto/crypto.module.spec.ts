import '#/load-env'
import { afterEach, describe, expect, it } from 'vitest'
import { env } from '#/config/env'
import { CryptoModule } from './crypto.module'
import {
  WALLET_SYNC_OPTIONS,
  type WalletSyncOptions,
} from './wallet-sync/wallet-sync.service'

/** The factory Nest runs at boot for the wallet sync options. */
function walletSyncFactory(): () => WalletSyncOptions {
  const providers = Reflect.getMetadata('providers', CryptoModule) as unknown[]
  const provider = providers.find(
    (candidate): candidate is { useFactory: () => WalletSyncOptions } =>
      typeof candidate === 'object' &&
      candidate !== null &&
      'provide' in candidate &&
      candidate.provide === WALLET_SYNC_OPTIONS,
  )
  if (!provider) throw new Error('WALLET_SYNC_OPTIONS provider missing')
  return provider.useFactory
}

// `config/env.ts` no longer reads the crypto chains (#1151): the module checks
// `EVM_RPC_URLS` when Nest builds it, so a malformed value still stops the boot.
describe('CryptoModule EVM_RPC_URLS', () => {
  const original = env.EVM_RPC_URLS
  const settings = env as { EVM_RPC_URLS: string | undefined }
  afterEach(() => {
    settings.EVM_RPC_URLS = original
  })

  it('stops the boot on a malformed value, even with wallet sync off', () => {
    settings.EVM_RPC_URLS = '{"999":"https://node.test/rpc"}'
    expect(walletSyncFactory()).toThrow('unsupported chain id 999')
    settings.EVM_RPC_URLS = '[1]'
    expect(walletSyncFactory()).toThrow('JSON object')
  })

  it('builds the options from a valid value', () => {
    settings.EVM_RPC_URLS = '{"1":"https://node.test/rpc"}'
    expect(() => walletSyncFactory()()).not.toThrow()
  })
})
