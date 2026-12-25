import { ChoiceTiles, Field, FieldError, FieldLabel, Input } from '@capi/ui'
import { KeyRoundIcon, WalletIcon } from 'lucide-react'
import { SummaryCards } from './AddCryptoParts'
import { NAME_MAX, SOURCE_COLORS } from './add-crypto-steps'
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
      layout="cards"
      advance
      options={[...CRYPTO_PROVIDERS.wallet, OTHER_PROVIDER].map((choice) => ({
        value: choice,
        label: choice === OTHER_PROVIDER ? 'Un autre wallet' : choice,
        icon: <WalletIcon />,
        color: SOURCE_COLORS.wallet,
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
    <SummaryCards
      kind="Wallet"
      name={name}
      icon={<WalletIcon />}
      color={SOURCE_COLORS.wallet}
      facts={keys.map((key, index) => ({
        icon: <KeyRoundIcon />,
        label: keyRecapLabel(key, index, keys.length),
        value: (
          <span className="font-mono">
            {maskPublicKey(key.publicKey.trim())}
          </span>
        ),
      }))}
      warning={
        syncOff ? 'Synchronisation désactivée sur ce serveur' : undefined
      }
    />
  )
}
