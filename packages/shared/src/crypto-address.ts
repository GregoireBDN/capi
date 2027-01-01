/**
 * A wallet's public address as it is pasted (#1954): what it is in a few
 * words, what is sent, and why it was refused. A private key or a recovery
 * phrase is stopped here, before anything leaves the device.
 */

import { EVM_CHAINS, publicKeyFormat } from './crypto-sources'
import type { ApiRefusal } from './crypto-sources'
import { walletKeyBody } from './crypto-wallet-keys'

/** Said under the field, always. */
export const NEVER_THE_PHRASE = 'Jamais ta phrase secrète'

export interface PastedAddress {
  tone: 'ok' | 'wrong' | 'danger'
  text: string
}

/** What was pasted; null while nothing is. */
export function pastedAddress(typed: string): PastedAddress | null {
  if (typed.trim() === '') return null
  const format = publicKeyFormat(typed)
  if (format.danger)
    return { tone: 'danger', text: 'C’est secret : ne le donne jamais' }
  if (format.error) return { tone: 'wrong', text: 'Adresse pas reconnue' }
  if (format.family === 'evm') return { tone: 'ok', text: 'Adresse Ethereum' }
  return format.kind === 'address'
    ? { tone: 'ok', text: 'Une adresse Bitcoin, elle seule sera lue' }
    : { tone: 'ok', text: 'Tout ton compte Bitcoin' }
}

/**
 * The address as it is sent: an Ethereum one is read on every chain Capi
 * reads, the addresses of an « xpub » are looked for, so neither is asked.
 */
export const addressBody = (typed: string) =>
  walletKeyBody({
    publicKey: typed,
    chains: [...EVM_CHAINS],
    label: '',
    addressType: 'detect',
  })

/** Why the API refused an address. */
export function addressRefusal(refusal: ApiRefusal | null): string {
  if (!refusal || refusal.status === null) return 'Pas de connexion, réessaie'
  const message = refusal.apiMessage ?? ''
  if (refusal.status === 409) return 'Cette adresse est déjà là'
  if (refusal.status !== 400) return 'Pas enregistré, réessaie'
  if (/private key|recovery phrase/i.test(message))
    return 'C’est secret : ne le donne jamais'
  if (/checksum/i.test(message)) return 'Mal recopiée : copie-la à nouveau'
  return 'Adresse pas reconnue'
}
