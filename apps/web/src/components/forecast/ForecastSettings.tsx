import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Label,
  Switch,
} from '@capi/ui'
import { useEffect, useId, useState } from 'react'
import type { AccountDto } from '#/api/types.gen'
import { AmountField } from '#/components/amount'
import type { AmountSign } from '@capi/shared/amounts'
import {
  parseThreshold,
  THRESHOLD_ERROR,
  THRESHOLD_LIMIT,
  thresholdToInput,
} from '@capi/shared/forecast'

interface ForecastSettingsProps {
  /** Checking and savings accounts that can be projected. */
  accounts: AccountDto[]
  selectedIds: readonly string[]
  onSelectedIdsChange: (ids: string[]) => void
  thresholdCents: number
  onThresholdChange: (cents: number) => void
  includeVariable: boolean
  onIncludeVariableChange: (value: boolean) => void
}

/** Accounts, low-balance threshold and the variable-spending toggle. */
export function ForecastSettings({
  accounts,
  selectedIds,
  onSelectedIdsChange,
  thresholdCents,
  onThresholdChange,
  includeVariable,
  onIncludeVariableChange,
}: ForecastSettingsProps) {
  const id = useId()
  const [text, setText] = useState(
    () => thresholdToInput(thresholdCents).amount,
  )
  const [sign, setSign] = useState(() => thresholdToInput(thresholdCents).sign)
  const [error, setError] = useState<string | null>(null)

  // The saved threshold is read after hydration (and may change elsewhere).
  useEffect(() => {
    const shown = thresholdToInput(thresholdCents)
    setText(shown.amount)
    setSign(shown.sign)
    setError(null)
  }, [thresholdCents])

  function commit(withSign: AmountSign = sign) {
    const cents = parseThreshold(text, withSign)
    if (cents === null) {
      setError(THRESHOLD_ERROR)
      return
    }
    setError(null)
    if (cents === thresholdCents) {
      const shown = thresholdToInput(cents)
      setText(shown.amount)
      setSign(shown.sign)
    } else onThresholdChange(cents)
  }

  function toggle(accountId: string, checked: boolean) {
    const next = checked
      ? [...selectedIds, accountId]
      : selectedIds.filter((selected) => selected !== accountId)
    if (next.length > 0) onSelectedIdsChange(next)
  }

  return (
    // In the « Réglages » sheet behind the title's gear (owner, 2026-12-18):
    // a few words per setting, the details left out.
    <div className="space-y-5">
      {accounts.length > 1 && (
        <fieldset className="space-y-1">
          <legend className="mb-1 px-1 text-sm font-semibold">Comptes</legend>
          <div className="card-surface rounded-card px-1 py-1">
            {accounts.map((account) => {
              const checked = selectedIds.includes(account.id)
              return (
                <div
                  key={account.id}
                  className="flex min-h-11 items-center gap-3 px-3"
                >
                  <Label
                    htmlFor={`${id}-${account.id}`}
                    className="min-w-0 flex-1 truncate font-normal"
                  >
                    {account.name}
                  </Label>
                  <Switch
                    id={`${id}-${account.id}`}
                    checked={checked}
                    // At least one account stays selected.
                    disabled={checked && selectedIds.length === 1}
                    onCheckedChange={(value) => toggle(account.id, value)}
                  />
                </div>
              )
            })}
          </div>
        </fieldset>
      )}

      <form
        onSubmit={(event) => {
          event.preventDefault()
          commit()
        }}
      >
        <Field data-invalid={error !== null}>
          <FieldLabel htmlFor={`${id}-threshold`} className="px-1">
            Seuil d’alerte
          </FieldLabel>
          <AmountField
            id={`${id}-threshold`}
            maxCents={THRESHOLD_LIMIT}
            value={text}
            onValueChange={(typed, typedSign) => {
              setText(typed)
              if (typedSign) setSign(typedSign)
            }}
            sign={sign}
            onSignChange={(next) => {
              setSign(next)
              // Saved at once, unless the amount is not one yet.
              if (parseThreshold(text, next) !== null) commit(next)
            }}
            aria-invalid={error !== null}
            aria-describedby={`${id}-threshold-help`}
            onBlur={() => commit()}
            data-saves-itself=""
          />
          {error ? (
            <FieldError>{error}</FieldError>
          ) : (
            <FieldDescription id={`${id}-threshold-help`} className="px-1">
              « − » pour un découvert
            </FieldDescription>
          )}
        </Field>
      </form>

      <div className="card-surface rounded-card flex min-h-14 items-center gap-3 px-4 py-2">
        <Label
          htmlFor={`${id}-variable`}
          className="flex-1 flex-col items-start gap-0 font-normal"
        >
          <span>Dépenses du quotidien</span>
          <span className="text-muted-foreground text-xs">
            Moyenne de 3 mois
          </span>
        </Label>
        <Switch
          id={`${id}-variable`}
          aria-label="Inclure les dépenses courantes estimées"
          checked={includeVariable}
          onCheckedChange={onIncludeVariableChange}
        />
      </div>
    </div>
  )
}
