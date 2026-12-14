import { DateField, Field, FieldError, FieldLabel } from '@capi/ui'
import { AmountField } from '#/components/amount'
import type { FormErrors, FormValues } from './account-form'

/** A gift card holds at most 10 000 € (an amount typo guard). */
const GIFT_CARD_MAX_CENTS = 1_000_000

/**
 * A gift card's amount (when it is created: its one-off credit) and its last
 * day, optional (#941).
 */
export function GiftCardFields({
  id,
  values,
  shown,
  set,
  today,
  creating,
}: {
  id: string
  values: FormValues
  shown: FormErrors
  set: (patch: Partial<FormValues>) => void
  today: string
  creating: boolean
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {creating && (
        <Field data-invalid={shown.value !== undefined}>
          <FieldLabel htmlFor={`${id}-gift-amount`}>Montant</FieldLabel>
          <AmountField
            maxCents={GIFT_CARD_MAX_CENTS}
            id={`${id}-gift-amount`}
            placeholder="50"
            value={values.value}
            aria-invalid={shown.value !== undefined}
            onValueChange={(typed) => set({ value: typed })}
          />
          {shown.value && <FieldError>{shown.value}</FieldError>}
        </Field>
      )}
      <Field data-invalid={shown.expiresOn !== undefined}>
        <FieldLabel htmlFor={`${id}-expires`}>Expire le</FieldLabel>
        <DateField
          id={`${id}-expires`}
          title="Expire le"
          min={today}
          clearable
          value={values.expiresOn}
          aria-invalid={shown.expiresOn !== undefined}
          onChange={(day) => set({ expiresOn: day })}
        />
        {shown.expiresOn && <FieldError>{shown.expiresOn}</FieldError>}
      </Field>
    </div>
  )
}
