import { Button, FieldError, OptionRow } from '@capi/ui'
import { RotateCcwIcon } from 'lucide-react'
import type { RecurringItemDto } from '#/api/types.gen'
import { centsToInput } from '@capi/shared/amounts'
import { AmountField } from '#/components/amount'
import { formatCents } from '@capi/shared/money'
import { CADENCE_RHYTHMS, CADENCES } from '@capi/shared/recurring'
import { PrepaidTermControl } from './PrepaidTermControl'
import { paymentCents } from '@capi/shared/recurring-draft'
import type { RecurringDraft } from '@capi/shared/recurring-draft'

interface ScreenProps {
  id: string
  item: RecurringItemDto
  draft: RecurringDraft
  onChange: (patch: Partial<RecurringDraft>) => void
}

/** The owner's amount (#767); empty follows the detected one, its hint. */
export function AmountScreen({
  id,
  item,
  draft,
  error,
  onChange,
}: ScreenProps & { error: string | null }) {
  // The owner's amount reads as fixed: the charges say if it varies.
  const varies =
    item.amountOverrideCents === null
      ? item.amountType === 'variable'
      : item.minAmountCents !== item.maxAmountCents
  return (
    <div className="space-y-3">
      <AmountField
        id={`${id}-amount`}
        autoFocus
        aria-label="Montant"
        groupClassName="mx-auto h-[64px] w-[12rem] max-w-full"
        className="text-center text-3xl font-semibold md:text-3xl"
        placeholder={centsToInput(item.detectedAmountCents)}
        aria-invalid={error !== null}
        value={draft.amount}
        onValueChange={(amount) => onChange({ amount })}
      />
      {error && <FieldError className="text-center">{error}</FieldError>}
      <div className="flex flex-wrap items-center justify-center gap-2 text-[15px]">
        <span className="text-muted-foreground tabular-nums">
          Détecté : {varies ? '~ ' : ''}
          {formatCents(item.detectedAmountCents)}
        </span>
        {draft.amount !== '' && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            iconStart={<RotateCcwIcon />}
            onClick={() => onChange({ amount: '' })}
          >
            Revenir
          </Button>
        )}
      </div>
    </div>
  )
}

/**
 * « Rythme » (#1253): charged every week, month, quarter or year, or paid
 * upfront for a term (#314); one choice for both.
 */
export function RhythmScreen({ item, draft, onChange }: ScreenProps) {
  return (
    <div className="space-y-5">
      <div
        role="radiogroup"
        aria-label="Rythme"
        className="card-surface rounded-card overflow-hidden py-1.5"
      >
        {CADENCES.map((cadence) => (
          <OptionRow
            key={cadence}
            tone="tint"
            selected={draft.termMonths === null && draft.cadence === cadence}
            label={CADENCE_RHYTHMS[cadence]}
            detail={cadence === item.detectedCadence ? 'Détecté' : undefined}
            onClick={() => onChange({ cadence, termMonths: null })}
          />
        ))}
      </div>
      {item.direction === 'debit' && (
        <PrepaidTermControl
          value={draft.termMonths}
          onChange={(termMonths) => onChange({ termMonths })}
          amountCents={paymentCents(item)}
        />
      )}
    </div>
  )
}
