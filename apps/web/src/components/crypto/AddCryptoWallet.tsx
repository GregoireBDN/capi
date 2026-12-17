import { ChoiceTiles, Field, FieldError, FieldLabel, Input } from '@capi/ui'
import { WalletIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Recap } from './AddCryptoParts'
import { NAME_MAX } from './add-crypto-steps'
import {
  CRYPTO_PROVIDERS,
  NewWalletKeys,
  OTHER_PROVIDER,
  WalletSyncOffNotice,
} from './CryptoSourceFields'
import type { CryptoSourceErrors } from './CryptoSourceFields'
import { maskPublicKey } from './sources'
import type { WalletKeyValues } from './WalletKeyFields'
import { keyRecapLabel } from './wallet-key-labels'

/** « Quel wallet ? » */
export function WalletProviderBody({
  provider,
  onPick,
}: {
  provider: string
  onPick: (provider: string) => void
}) {
  return (
    <ChoiceTiles
      aria-label="Quel wallet ?"
      layout="rows"
      advance
      options={[...CRYPTO_PROVIDERS.wallet, OTHER_PROVIDER].map((choice) => ({
        value: choice,
        label: choice === OTHER_PROVIDER ? 'Un autre wallet' : choice,
        icon: <WalletIcon />,
      }))}
      value={provider || null}
      onValueChange={onPick}
    />
  )
}

/** The wallet's public keys (and its name, for another wallet). */
export function WalletKeysBody({
  id,
  provider,
  name,
  keys,
  errors,
  keyError,
  onName,
  onKeys,
}: {
  id: string
  provider: string
  name: string
  keys: WalletKeyValues[]
  /** Shown once « Suivant » was pressed. */
  errors: CryptoSourceErrors
  keyError?: string
  onName: (name: string) => void
  onKeys: (keys: WalletKeyValues[]) => void
}) {
  return (
    <div className="space-y-4">
      {provider === OTHER_PROVIDER && (
        <Field data-invalid={errors.otherProvider !== undefined}>
          <FieldLabel htmlFor={`${id}-wallet-name`}>Nom du wallet</FieldLabel>
          <Input
            id={`${id}-wallet-name`}
            autoComplete="off"
            maxLength={NAME_MAX}
            value={name}
            aria-invalid={errors.otherProvider !== undefined}
            onChange={(event) => onName(event.target.value)}
          />
          {errors.otherProvider && (
            <FieldError>{errors.otherProvider}</FieldError>
          )}
        </Field>
      )}
      <NewWalletKeys
        id={id}
        keys={keys}
        errors={errors.walletKeys}
        serverError={keyError}
        provider={provider}
        onChange={onKeys}
      />
      <WalletSyncOffNotice />
    </div>
  )
}

/** What will be followed, and when its balances are read. */
export function WalletSummaryBody({
  name,
  keys,
  syncOff,
}: {
  name: string
  keys: WalletKeyValues[]
  syncOff: boolean
}) {
  return (
    <div className="space-y-3">
      <Recap
        rows={[
          ['Wallet', name],
          ...keys.map((key, index): [string, ReactNode] => [
            keyRecapLabel(key, index, keys.length),
            <span key={index} className="font-mono text-xs">
              {maskPublicKey(key.publicKey.trim())}
            </span>,
          ]),
        ]}
      />
      <p className="text-muted-foreground text-sm">
        {syncOff
          ? 'La synchronisation est désactivée sur ce serveur : ses soldes ne seront pas lus tant qu’elle le reste.'
          : 'Ses soldes sont lus sur la blockchain juste après, sur sa page. Seules les clés publiques sont envoyées.'}
      </p>
    </div>
  )
}
