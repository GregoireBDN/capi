import { formatCents } from '@capi/shared/money'
import { titleFigures } from '@capi/shared/titles'
import type { HandTitleErrors, TitleDraft } from '@capi/shared/titles'
import { FieldError, Input, Label } from '@capi/ui'
import { useId } from 'react'
import { HoldingRow } from '#/components/steps'

/**
 * Under how many of a title there are (#1955): the price of one, filled in
 * when Capi knows it, what was paid for one where it is asked, and all of
 * them together.
 */
export function TitleRows({
  draft,
  onChange,
  withPaid = false,
}: {
  draft: TitleDraft
  onChange: (draft: TitleDraft) => void
  /** Asks what one was paid too, which gives the result. */
  withPaid?: boolean
}) {
  const { totalCents } = titleFigures(draft)
  return (
    <>
      <PriceRow
        label="Prix d’un titre"
        value={draft.price}
        onChange={(price) => onChange({ ...draft, price })}
      />
      {withPaid && (
        <PriceRow
          label="Payé par titre"
          value={draft.paid}
          onChange={(paid) => onChange({ ...draft, paid })}
        />
      )}
      <HoldingRow label="En tout">
        {totalCents === null ? '—' : formatCents(totalCents)}
      </HoldingRow>
    </>
  )
}

function PriceRow({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  const id = useId()
  return (
    <HoldingRow label={label} htmlFor={id}>
      <span className="field-fill inline-flex h-[44px] max-w-full items-center gap-1 rounded-[14px] px-3">
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0,00"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          style={{ width: `${Math.max(value.length, 4)}ch` }}
          className="placeholder:text-muted-foreground max-w-[9ch] min-w-0 bg-transparent text-right text-[17px] outline-none"
        />
        <span aria-hidden>€</span>
      </span>
    </HoldingRow>
  )
}

/**
 * A share or a fund no list knows, typed by hand: its name and the code its
 * bank or broker shows beside it.
 */
export function HandTitleFields({
  typed,
  onChange,
  errors,
}: {
  typed: { name: string; isin: string }
  onChange: (typed: { name: string; isin: string }) => void
  /** What is missing, once « Continuer » was touched. */
  errors: HandTitleErrors
}) {
  const id = useId()
  return (
    <div className="card-surface rounded-card space-y-4 p-4">
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-name`}>Son nom</Label>
        <Input
          id={`${id}-name`}
          autoFocus
          maxLength={200}
          autoComplete="off"
          value={typed.name}
          aria-invalid={errors.name !== undefined}
          aria-describedby={errors.name ? `${id}-name-error` : undefined}
          onChange={(event) => onChange({ ...typed, name: event.target.value })}
        />
        {errors.name && (
          <FieldError id={`${id}-name-error`}>{errors.name}</FieldError>
        )}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-isin`}>Son code (ISIN)</Label>
        <Input
          id={`${id}-isin`}
          maxLength={16}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          placeholder="FR0000000000"
          value={typed.isin}
          aria-invalid={errors.isin !== undefined}
          aria-describedby={`${id}-isin-help`}
          onChange={(event) => onChange({ ...typed, isin: event.target.value })}
        />
        {errors.isin ? (
          <FieldError id={`${id}-isin-help`}>{errors.isin}</FieldError>
        ) : (
          <p id={`${id}-isin-help`} className="text-muted-foreground text-sm">
            12 caractères, à côté du nom chez ton courtier
          </p>
        )}
      </div>
    </div>
  )
}
