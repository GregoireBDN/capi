import { formatWholeEuros } from './money'
import { freeAccountName } from './account-name'
import { TYPED_ACCOUNT_NAME } from './crypto-add'
import type { CryptoAddAccount } from './crypto-add'
import { cryptoPlaceNamed, typedPlace } from './crypto-places'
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

/** An account as `GET /api/crypto/portfolio` sums it up. */
interface SummedAccount {
  name: string
  institution: string | null
  source: CryptoAccountSource | null
  valueCents: number
  holdingCount: number
}

/** One line of « Tes cryptos »: a place, how many coins, what they are worth. */
export function cryptoAccountLine(account: SummedAccount): {
  /** Its logo's; null for coins typed alone. */
  place: CryptoPlace | null
  words: string
  amount: string | undefined
} {
  const { institution, name, source, valueCents, holdingCount: count } = account
  const place =
    cryptoPlaceNamed(institution) ??
    cryptoPlaceNamed(name) ??
    (institution ? typedPlace(institution, 'platform') : null)
  // No price yet: never « 0 € », which would read as worth nothing.
  const amount = valueCents > 0 ? formatWholeEuros(valueCents) : undefined
  if (count === 0)
    return {
      place,
      words: source === 'wallet' ? 'Adresse gardée' : 'Vide',
      amount,
    }
  return {
    place,
    words: count > 1 ? `${count} cryptos` : '1 crypto',
    amount: amount ?? 'Sans prix',
  }
}
