import { Injectable, type OnModuleInit } from '@nestjs/common'
import { AccountExtensions, type WalletKeysSetup } from '#/accounts'
import {
  insertWalletKeys,
  type PreparedWalletKey,
  prepareWalletKeys,
} from './wallet-keys.repository'

/** How the accounts domain checks and saves a crypto account's keys (#972). */
export const walletKeysSetup: WalletKeysSetup<PreparedWalletKey> = {
  prepare: prepareWalletKeys,
  insert: insertWalletKeys,
}

/** Account extensions with the wallet keys setup (outside Nest, e.g. specs). */
export function withWalletKeys(): AccountExtensions {
  const extensions = new AccountExtensions()
  extensions.registerWalletKeys(walletKeysSetup as WalletKeysSetup)
  return extensions
}

/** Gives the accounts domain the wallet keys setup when the app starts. */
@Injectable()
export class WalletKeysRegistration implements OnModuleInit {
  constructor(private readonly extensions: AccountExtensions) {}

  onModuleInit(): void {
    this.extensions.registerWalletKeys(walletKeysSetup as WalletKeysSetup)
  }
}
