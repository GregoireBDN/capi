import {
  Button,
  DateField,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  NativeSelectOption,
} from '@capi/ui'
import type { useSignedText } from '#/components/amount'
import { LARGE_AMOUNT_CENTS } from '@capi/shared/amounts'
import { AmountField } from '#/components/amount'
import type { AccountDto } from '#/api/types.gen'
import { CRYPTO_SOURCE_LABELS } from '#/components/crypto'
import { useAccountTypeShown } from '#/lib/modules'
import {
  ACCOUNT_TYPE_OPTIONS,
  startsWithBalance,
  startsWithValue,
} from './account-form'
import type { FormErrors, FormValues } from './account-form'

type SignedTextField = ReturnType<typeof useSignedText>

/** The first balance or value typed when the account is created. */
export function StartingValueFields({
  id,
  values,
  shown,
  set,
  today,
  followsBalance,
  balanceField,
  contributionsField,
}: {
  id: string
  values: FormValues
  shown: FormErrors
  set: (patch: Partial<FormValues>) => void
  today: string
  followsBalance: boolean
  balanceField: SignedTextField
  contributionsField: SignedTextField
}) {
  return (
    <>
      {followsBalance && (
        <Field data-invalid={shown.value !== undefined}>
          <FieldLabel htmlFor={`${id}-balance-today`}>
            Solde aujourd’hui
          </FieldLabel>
          <AmountField
            maxCents={LARGE_AMOUNT_CENTS}
            id={`${id}-balance-today`}
            placeholder="0,00"
            aria-invalid={shown.value !== undefined}
            {...balanceField}
          />
          {shown.value && <FieldError>{shown.value}</FieldError>}
        </Field>
      )}
      {startsWithBalance(values.type) && (
        <Field data-invalid={shown.value !== undefined}>
          <FieldLabel htmlFor={`${id}-balance`}>Solde actuel</FieldLabel>
          <AmountField
            maxCents={LARGE_AMOUNT_CENTS}
            id={`${id}-balance`}
            placeholder="0,00"
            value={values.value}
            aria-invalid={shown.value !== undefined}
            onValueChange={(typed) => set({ value: typed })}
          />
          {shown.value ? (
            <FieldError>{shown.value}</FieldError>
          ) : (
            <FieldDescription>
              Facultatif : le solde affiché par l’application de la carte. Les
              crédits et paiements saisis à partir d’aujourd’hui s’y ajoutent.
            </FieldDescription>
          )}
        </Field>
      )}
      {startsWithValue(values.type) && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field data-invalid={shown.value !== undefined}>
              <FieldLabel htmlFor={`${id}-value`}>Valeur actuelle</FieldLabel>
              <AmountField
                maxCents={LARGE_AMOUNT_CENTS}
                id={`${id}-value`}
                placeholder="12 345,67"
                value={values.value}
                aria-invalid={shown.value !== undefined}
                onValueChange={(typed) => set({ value: typed })}
              />
              {shown.value && <FieldError>{shown.value}</FieldError>}
            </Field>
            <Field data-invalid={shown.date !== undefined}>
              <FieldLabel htmlFor={`${id}-date`}>À la date du</FieldLabel>
              <DateField
                id={`${id}-date`}
                title="À la date du"
                max={today}
                value={values.date}
                aria-invalid={shown.date !== undefined}
                onChange={(day) => set({ date: day })}
              />
              {shown.date && <FieldError>{shown.date}</FieldError>}
            </Field>
          </div>
          <Field data-invalid={shown.contributions !== undefined}>
            <FieldLabel htmlFor={`${id}-contributions`}>Investi</FieldLabel>
            <AmountField
              maxCents={LARGE_AMOUNT_CENTS}
              id={`${id}-contributions`}
              placeholder="10 000"
              aria-invalid={shown.contributions !== undefined}
              {...contributionsField}
            />
            {shown.contributions ? (
              <FieldError>{shown.contributions}</FieldError>
            ) : (
              <FieldDescription>
                Facultatif : le total versé moins les retraits, pour suivre le
                résultat. Il peut aussi être renseigné plus tard, depuis la page
                du compte.
              </FieldDescription>
            )}
          </Field>
        </>
      )}
    </>
  )
}

/** Archive or delete an existing account. */
export function EndSection({
  id,
  archived,
  restoring,
  onArchive,
  onDelete,
}: {
  id: string
  archived: boolean
  restoring: boolean
  onArchive: () => void
  onDelete: () => void
}) {
  return (
    <section aria-labelledby={`${id}-end`} className="space-y-3 pt-4">
      <h3 id={`${id}-end`} className="text-sm font-medium">
        {archived ? 'Réactiver ou supprimer' : 'Archiver ou supprimer'}
      </h3>
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">
          {archived
            ? 'Archivé : il n’apparaît plus dans les listes ni les imports, son historique est conservé.'
            : 'Archiver le retire des listes et des imports en gardant son historique. Vous pourrez le réactiver.'}
        </p>
        <Button
          type="button"
          variant="secondary"
          outline
          className="w-full"
          loading={restoring}
          onClick={onArchive}
        >
          {archived ? 'Réactiver' : 'Archiver'}
        </Button>
      </div>
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">
          Supprimer efface le compte et toutes ses données, pour un compte créé
          par erreur ou en double. C’est définitif.
        </p>
        <Button
          type="button"
          variant="danger"
          outline
          className="w-full"
          onClick={onDelete}
        >
          Supprimer le compte
        </Button>
      </div>
    </section>
  )
}

/** A crypto account's source, fixed when it is created. */
export function CryptoSourceInfo({ account }: { account: AccountDto }) {
  return (
    <div className="space-y-1 text-sm">
      <p className="font-medium">Source</p>
      <p>
        {[
          account.cryptoSource && CRYPTO_SOURCE_LABELS[account.cryptoSource],
          account.institution,
        ]
          .filter(Boolean)
          .join(' · ') || '—'}
      </p>
      <p className="text-muted-foreground">
        Fixée à la création. Pour une autre plateforme ou un autre wallet, créez
        un nouveau compte.
      </p>
    </div>
  )
}

/** The type picker's options: the kinds of a module off leave (#983). */
export function AccountTypeOptions() {
  const shown = useAccountTypeShown()
  return ACCOUNT_TYPE_OPTIONS.filter(({ type }) => shown(type)).map(
    ({ type, label }) => (
      <NativeSelectOption key={type} value={type}>
        {label}
      </NativeSelectOption>
    ),
  )
}
