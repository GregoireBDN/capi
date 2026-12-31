import { Button } from '@capi/ui'
import { BanIcon, CheckIcon } from 'lucide-react'
import { useState } from 'react'
import type { TransactionDto } from '#/api/types.gen'
import {
  choiceOf,
  DEFAULT_TERM,
  periodOf,
} from '@capi/shared/subscription-follow'
import type { FollowChoice, PayPeriod } from '@capi/shared/subscription-follow'
import { displayLabel } from '@capi/shared/transaction-labels'
import {
  FORM_SHEET_KEY,
  FormSheetFooter,
  SheetScroll,
} from '#/components/sheets'
import { formatCents } from '@capi/shared/money'
import { currentDay } from '@capi/shared/calendar'
import { formatDayMonth } from '@capi/shared/recurring'
import { planFigures } from '@capi/shared/new-subscription'
import { PlanCard, PlanFigure } from './PlanCard'
import { PeriodList } from './PeriodList'

/**
 * « Abonnement » of the transaction editor (#784): « Nouvel abonnement »
 * filled in from the expense (#1263): its card, and how often it is paid,
 * one list (`PeriodList`), opened on what is chosen, else on what the
 * expense suggests, else on the month. « Suivre » puts the choice in the
 * editor's draft, saved by « Enregistrer »; « Ne plus suivre » takes it out.
 */
export function FollowScreen({
  item,
  value,
  onChange,
}: {
  /** The transaction as the draft has it (its amount and day). */
  item: Pick<
    TransactionDto,
    | 'amountCents'
    | 'bookingDate'
    | 'rawLabel'
    | 'merchant'
    | 'accountName'
    | 'prepaidSuggestion'
    | 'recurringItem'
  >
  value: FollowChoice
  /** The choice made: the screen is left. */
  onChange: (value: FollowChoice) => void
}) {
  const today = currentDay()
  const suggested = item.prepaidSuggestion?.termMonths ?? null
  const [period, setPeriod] = useState<PayPeriod>(
    () => periodOf(value) ?? suggested ?? 'monthly',
  )
  const prepaid = typeof period === 'number'
  const rhythm = prepaid ? 'prepaid' : period
  const followed = value.cadence !== null || value.termMonths !== null
  const amountCents = -item.amountCents
  const figures = planFigures({
    rhythm,
    amountCents,
    termMonths: prepaid ? period : DEFAULT_TERM,
    from: item.bookingDate,
    today,
    after: true,
  })
  const name = item.recurringItem?.name ?? displayLabel(item)

  return (
    <>
      <SheetScroll className="space-y-4 px-4 pt-1 pb-3">
        <PlanCard
          markName={name}
          name={
            <p className="truncate text-[19px] leading-tight font-semibold">
              {name}
            </p>
          }
          detail={<p className="truncate text-[14px]">{item.accountName}</p>}
          figure={<PlanFigure figures={figures} />}
          figures={figures}
          rhythm={rhythm}
          paid={
            prepaid &&
            `Payé ${formatCents(amountCents)} le ${formatDayMonth(item.bookingDate, today)}`
          }
          today={today}
        />
        <PeriodList
          value={period}
          amountCents={amountCents}
          onPick={setPeriod}
        />
      </SheetScroll>
      <FormSheetFooter>
        <Button
          type="button"
          className={FORM_SHEET_KEY}
          onClick={() => onChange(choiceOf(period))}
        >
          <CheckIcon aria-hidden strokeWidth={2.6} />
          {followed ? 'Valider' : 'Suivre'}
        </Button>
        {followed && (
          <Button
            type="button"
            variant="danger"
            className={FORM_SHEET_KEY}
            onClick={() => onChange({ cadence: null, termMonths: null })}
          >
            <BanIcon aria-hidden />
            Ne plus suivre
          </Button>
        )}
      </FormSheetFooter>
    </>
  )
}
