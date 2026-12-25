import type { AccountDto } from '#/api/types.gen'
import { ACCOUNT_TYPE_LABELS } from '@capi/shared/accounts'

export { valueAgeText } from '@capi/shared/positions'

/** What a crypto account is, by where its holdings come from. */
const CRYPTO_KIND_LABELS = {
  exchange: 'Plateforme crypto',
  wallet: 'Wallet crypto',
  manual: 'Compte crypto',
} as const

/**
 * The kind of an account, the last step of its page's breadcrumb (#404,
 * the owner's choice on #408: « Comptes › Assurance vie », its own name
 * being the title): its type, a crypto account's source (« Plateforme
 * crypto », « Wallet crypto »), « Crypto » alone saying too little.
 */
export function accountKindLabel(
  account: Pick<AccountDto, 'type' | 'cryptoSource'>,
): string {
  if (account.type === 'crypto' && account.cryptoSource) {
    return CRYPTO_KIND_LABELS[account.cryptoSource]
  }
  return ACCOUNT_TYPE_LABELS[account.type]
}
