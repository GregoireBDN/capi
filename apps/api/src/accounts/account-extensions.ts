import { Injectable } from '@nestjs/common'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type * as schema from '#/database/schema'
import type { WalletKeyInputDto } from './dto/wallet-key-input.dto'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

/**
 * How a crypto account's wallet keys are checked and saved. The crypto
 * domain provides it, so accounts never import crypto (#972).
 */
export interface WalletKeysSetup<Key = unknown> {
  /** Validates and normalizes typed keys: a 400 names what is wrong, never the key. */
  prepare(inputs: readonly WalletKeyInputDto[]): Key[]
  /** Saves prepared keys of the account, in the caller's transaction. */
  insert(
    executor: Db | Tx,
    accountId: string,
    keys: readonly Key[],
  ): Promise<unknown>
}

/**
 * Extension points of the accounts domain, filled by the modules that build
 * on it when they start (Nest `onModuleInit`).
 */
@Injectable()
export class AccountExtensions {
  private keys: WalletKeysSetup | null = null

  registerWalletKeys(setup: WalletKeysSetup): void {
    this.keys = setup
  }

  /** The wallet keys setup; an error when the crypto module is not loaded. */
  walletKeys(): WalletKeysSetup {
    if (!this.keys) throw new Error('No wallet keys setup is registered')
    return this.keys
  }
}
