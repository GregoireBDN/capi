import { Button, FieldError } from '@capi/ui'
import { RotateCcwIcon } from 'lucide-react'
import type { RecurringItemDto } from '#/api/types.gen'
import { centsToInput } from '@capi/shared/amounts'
import { AmountField } from '#/components/amount'
import { formatCents } from '@capi/shared/money'
import { PAY_PERIODS } from '@capi/shared/subscription-follow'
import { PeriodList } from './PeriodList'
import {
  CREDIT_PERIODS,
  draftPeriod,
  paymentCents,
  periodOfCadence,
  periodPatch,
} from '@capi/shared/recurring-draft'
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
 * « Rythme » (#1253): how often it is paid, one list (the owner's « Une
 * liste », 2026-12-30). An income is offered up to a year.
 */
export function RhythmScreen({ item, draft, onChange }: ScreenProps) {
  return (
    <PeriodList
      value={draftPeriod(draft)}
      amountCents={paymentCents(item)}
      offered={item.direction === 'debit' ? PAY_PERIODS : CREDIT_PERIODS}
      detected={periodOfCadence(item.detectedCadence)}
      onPick={(period) => onChange(periodPatch(item, period))}
    />
  )
}
