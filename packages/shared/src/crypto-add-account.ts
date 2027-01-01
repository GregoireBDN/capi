import { freeAccountName } from './account-name'
import { TYPED_ACCOUNT_NAME } from './crypto-add'
import type { CryptoAddAccount } from './crypto-add'
import type { CryptoPlace } from './crypto-places'
import type {
  CryptoAccountSource,
  CryptoExchangeProvider,
} from './crypto-sources'

/** An account as the API lists it, what matters here. */
interface ListedAccount {
  id: string
  name: string
  type: string
  institution: string | null
  archivedAt: string | null
  cryptoSource: CryptoAccountSource | null
  cryptoProvider: CryptoExchangeProvider | null
}

/** The open crypto accounts, as « Ajouter des cryptos » reads them (#1954). */
export const cryptoAddAccounts = (
  accounts: readonly ListedAccount[],
): CryptoAddAccount[] =>
  accounts
    .filter(({ type, archivedAt }) => type === 'crypto' && archivedAt === null)
    .map(({ id, name, institution, cryptoSource, cryptoProvider }) => ({
      id,
      name,
      institution,
      source: cryptoSource,
      provider: cryptoProvider,
    }))

/**
 * The account made with the first thing that goes in it, named after its
 * place, and never like another one.
 */
export const newCryptoAccount = (
  place: CryptoPlace | null,
  taken: readonly CryptoAddAccount[],
) => ({
  name: freeAccountName(
    place?.name ?? TYPED_ACCOUNT_NAME,
    taken.map(({ name }) => name),
  ),
  type: 'crypto' as const,
  institution: place?.name ?? null,
})

/** How the account a file goes to is made. */
export const fileAccountSource = (place: CryptoPlace | null) => ({
  cryptoSource: 'exchange' as const,
  cryptoProvider: place?.provider ?? ('other' as const),
})
