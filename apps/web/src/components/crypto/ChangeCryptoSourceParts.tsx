import {
  Alert,
  AlertDescription,
  AlertTitle,
  ChoiceTiles,
  Field,
  FieldError,
  FieldLabel,
  Input,
} from '@capi/ui'
import { Building2Icon } from 'lucide-react'
import { NAME_MAX } from './add-crypto-steps'
import { Recap } from './AddCryptoParts'
import { WalletSummaryBody } from './AddCryptoWallet'
import {
  CRYPTO_PROVIDERS,
  cryptoProviderName,
  OTHER_PROVIDER,
} from './CryptoSourceFields'
import type { CryptoSourceValues } from './CryptoSourceFields'

/* The screens of « Changer de source » (#1282) that are its own. */

/** « Ce compte a des avoirs saisis à la main »: nothing to choose yet. */
export function HeldNotice() {
  return (
    <Alert variant="warning">
      <AlertTitle>Ce compte a des avoirs saisis à la main</AlertTitle>
      <AlertDescription>
        Supprimez-les d’abord : ils seraient comptés deux fois.
      </AlertDescription>
    </Alert>
  )
}

/** « Quelle plateforme ? »: a known one, or another and its name. */
export function ExchangeBody({
  id,
  values,
  error,
  onPick,
  onName,
}: {
  id: string
  values: CryptoSourceValues
  /** Shown once « Suivant » was pressed. */
  error?: string
  onPick: (provider: string) => void
  onName: (name: string) => void
}) {
  return (
    <div className="space-y-4">
      <ChoiceTiles
        aria-label="Quelle plateforme ?"
        layout="rows"
        advance
        options={[...CRYPTO_PROVIDERS.exchange, OTHER_PROVIDER].map(
          (choice) => ({
            value: choice,
            label: choice === OTHER_PROVIDER ? 'Une autre plateforme' : choice,
            icon: <Building2Icon />,
          }),
        )}
        value={values.provider || null}
        onValueChange={onPick}
      />
      {values.provider === OTHER_PROVIDER && (
        <Field data-invalid={error !== undefined}>
          <FieldLabel htmlFor={`${id}-exchange-name`}>
            Nom de la plateforme
          </FieldLabel>
          <Input
            id={`${id}-exchange-name`}
            autoComplete="off"
            maxLength={NAME_MAX}
            value={values.otherProvider}
            aria-invalid={error !== undefined}
            onChange={(event) => onName(event.target.value)}
          />
          {error && <FieldError>{error}</FieldError>}
        </Field>
      )}
    </div>
  )
}

/** What the account becomes, before « Relier ». */
export function SummaryBody({
  values,
  syncOff,
}: {
  values: CryptoSourceValues
  syncOff: boolean
}) {
  const name = cryptoProviderName(values)
  if (values.cryptoKind === 'wallet') {
    return (
      <WalletSummaryBody
        name={name}
        keys={values.walletKeys}
        syncOff={syncOff}
      />
    )
  }
  return (
    <div className="space-y-3">
      <Recap rows={[['Plateforme', name]]} />
      <p className="text-muted-foreground text-sm">
        Ses avoirs viendront de ses exports : importez-en un juste après, sur la
        page du compte.
      </p>
    </div>
  )
}
