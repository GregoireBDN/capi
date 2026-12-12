import {
  Button,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Input,
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
  RadioCard,
  RadioCardGroup,
} from '@capi/ui'
import type { ReactNode } from 'react'
import type { PortfolioAccountDto } from '#/api/types.gen'
import { parseAmountToCents } from '#/components/amount'
import { formatCents } from '#/lib/money'
import { Recap } from './AddCryptoParts'
import { NAME_MAX, NEW_ACCOUNT } from './add-crypto-steps'
import {
  formatPrice,
  formatQuantity,
  parsePriceInput,
  parseQuantityInput,
} from './format'
import { AssetPicker } from './HoldingEditor'
import type { Asset } from './HoldingEditor'

type ManualErrors = Partial<
  Record<'quantity' | 'invested' | 'price' | 'name', string>
>

/** What is typed for a manual line. */
export interface ManualInput {
  quantity: string
  invested: string
  price: string
  target: string
  newName: string
}

/** The typed line read, and what is wrong with it. */
export function readManualLine(input: ManualInput, priceApiEnabled: boolean) {
  const { quantity, invested, price } = input
  const quantityValue = parseQuantityInput(quantity)
  const investedCents =
    invested.trim() === '' ? null : parseAmountToCents(invested)
  const priceValue = price.trim() === '' ? null : parsePriceInput(price)
  const errors: ManualErrors = {}
  if (quantity.trim() === '') errors.quantity = 'Indiquez la quantité'
  else if (quantityValue === null)
    errors.quantity = 'Quantité invalide (ex. 0,125, jusqu’à 18 décimales)'
  if (invested.trim() !== '' && (investedCents === null || investedCents < 0))
    errors.invested = 'Montant invalide (ex. 1 500)'
  if (!priceApiEnabled && price.trim() !== '' && priceValue === null)
    errors.price = 'Cours invalide (ex. 0,00123)'
  if (input.target === NEW_ACCOUNT && input.newName.trim().length > NAME_MAX)
    errors.name = '100 caractères maximum'
  return { quantityValue, investedCents, priceValue, errors }
}

/** « Quel actif ? »: the one kept above the search (#323). */
export function ManualAssetBody({
  id,
  asset,
  onKeep,
  onPick,
}: {
  id: string
  asset: Asset | null
  onKeep: () => void
  onPick: (asset: Asset) => void
}) {
  return (
    // The asset kept above the search, whose results run down the rest of
    // the screen: typing moves nothing (#323).
    <div className="space-y-3">
      {asset && (
        <Button
          type="button"
          variant="secondary"
          outline
          className="w-full justify-start"
          onClick={onKeep}
        >
          <span className="truncate">
            Garder {asset.symbol} · {asset.name}
          </span>
        </Button>
      )}
      <Field>
        <FieldLabel htmlFor={`${id}-asset`}>Rechercher un actif</FieldLabel>
        <AssetPicker id={`${id}-asset`} invalid={false} fill onPick={onPick} />
      </Field>
    </div>
  )
}

/** One amount field with its unit, its error or its hint. */
function AmountField({
  id,
  label,
  placeholder,
  unit,
  value,
  error,
  hint,
  onChange,
}: {
  id: string
  label: string
  placeholder: string
  unit: ReactNode
  value: string
  error?: string
  hint?: string
  onChange: (value: string) => void
}) {
  return (
    <Field data-invalid={error !== undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <InputGroup>
        <InputGroupInput
          id={id}
          inputMode="decimal"
          autoComplete="off"
          placeholder={placeholder}
          value={value}
          aria-invalid={error !== undefined}
          onChange={(event) => onChange(event.target.value)}
        />
        <InputGroupAddon align="inline-end">
          <InputGroupText>{unit}</InputGroupText>
        </InputGroupAddon>
      </InputGroup>
      {error ? (
        <FieldError>{error}</FieldError>
      ) : (
        hint && <FieldDescription>{hint}</FieldDescription>
      )}
    </Field>
  )
}

/** « Où sont-elles ? »: a manual account, or a new one. */
function TargetFields({
  id,
  accounts,
  target,
  newName,
  error,
  onTarget,
  onNewName,
}: {
  id: string
  accounts: readonly PortfolioAccountDto[]
  target: string
  newName: string
  error?: string
  onTarget: (target: string) => void
  onNewName: (name: string) => void
}) {
  return (
    <fieldset className="space-y-2">
      <legend id={`${id}-target-legend`} className="mb-2 text-sm font-medium">
        Où sont-elles ?
      </legend>
      {accounts.length > 0 && (
        <RadioCardGroup
          aria-labelledby={`${id}-target-legend`}
          className="grid-cols-1"
          value={target}
          onValueChange={onTarget}
        >
          {accounts.map((account) => (
            <RadioCard
              key={account.accountId}
              value={account.accountId}
              className="font-medium break-words"
            >
              {account.name}
            </RadioCard>
          ))}
          <RadioCard value={NEW_ACCOUNT} className="font-medium">
            Ailleurs
          </RadioCard>
        </RadioCardGroup>
      )}
      {target === NEW_ACCOUNT && (
        <Field data-invalid={error !== undefined}>
          <FieldLabel htmlFor={`${id}-new-name`}>
            Plateforme ou wallet
          </FieldLabel>
          <Input
            id={`${id}-new-name`}
            autoComplete="off"
            maxLength={NAME_MAX}
            placeholder="Kraken, Bitpanda… (facultatif)"
            value={newName}
            aria-invalid={error !== undefined}
            onChange={(event) => onNewName(event.target.value)}
          />
          {error && <FieldError>{error}</FieldError>}
        </Field>
      )}
    </fieldset>
  )
}

/** « Combien ? »: quantity, invested amount, price, and where. */
export function ManualAmountBody({
  id,
  asset,
  input,
  errors,
  accounts,
  priceApiEnabled,
  onChange,
}: {
  id: string
  asset: Asset | null
  input: ManualInput
  /** Shown once « Suivant » was pressed. */
  errors: ManualErrors
  accounts: readonly PortfolioAccountDto[]
  priceApiEnabled: boolean
  onChange: (change: Partial<ManualInput>) => void
}) {
  return (
    <div className="space-y-4">
      <p className="text-muted-foreground text-sm">
        <span className="text-foreground font-medium">{asset?.symbol}</span> ·{' '}
        {asset?.name}
      </p>
      <AmountField
        id={`${id}-quantity`}
        label="Quantité"
        placeholder="0,125"
        unit={asset?.symbol}
        value={input.quantity}
        error={errors.quantity}
        onChange={(quantity) => onChange({ quantity })}
      />
      <AmountField
        id={`${id}-invested`}
        label="Montant investi"
        placeholder="Facultatif"
        unit="€"
        value={input.invested}
        error={errors.invested}
        hint="Ce que ces cryptos vous ont coûté, pour calculer le résultat."
        onChange={(invested) => onChange({ invested })}
      />
      {!priceApiEnabled && (
        <AmountField
          id={`${id}-price`}
          label="Cours manuel"
          placeholder="Facultatif"
          unit="€ / unité"
          value={input.price}
          error={errors.price}
          hint="Cours automatiques désactivés : saisissez celui de cet actif."
          onChange={(price) => onChange({ price })}
        />
      )}
      <TargetFields
        id={id}
        accounts={accounts}
        target={input.target}
        newName={input.newName}
        error={errors.name}
        onTarget={(target) => onChange({ target })}
        onNewName={(newName) => onChange({ newName })}
      />
    </div>
  )
}

/** What will be added, and how it is kept up to date. */
export function ManualSummaryBody({
  asset,
  line,
  accountName,
  isNew,
  priceApiEnabled,
}: {
  asset: Asset | null
  line: ReturnType<typeof readManualLine>
  accountName: string
  isNew: boolean
  priceApiEnabled: boolean
}) {
  const { quantityValue, investedCents, priceValue } = line
  return (
    <div className="space-y-3">
      <Recap
        rows={[
          ['Actif', `${asset?.name} (${asset?.symbol})`],
          [
            'Quantité',
            `${quantityValue ? formatQuantity(quantityValue) : ''} ${asset?.symbol ?? ''}`,
          ],
          ...(investedCents !== null
            ? [['Investi', formatCents(investedCents)] as [string, string]]
            : []),
          ...(!priceApiEnabled && priceValue
            ? [['Cours', formatPrice(priceValue)] as [string, string]]
            : []),
          ['Compte', isNew ? `${accountName} (nouveau)` : accountName],
        ]}
      />
      <p className="text-muted-foreground text-sm">
        {priceApiEnabled
          ? 'Sa valeur suit le cours du jour. Vous mettrez la quantité à jour vous-même.'
          : 'Vous mettrez la quantité et le cours à jour vous-même.'}
      </p>
    </div>
  )
}
