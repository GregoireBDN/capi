import { Button } from '@capi/ui'
import { BanIcon, CheckIcon } from 'lucide-react'
import { useState } from 'react'
import type { TransactionDto } from '#/api/types.gen'
import { DEFAULT_TERM } from '@capi/shared/subscription-follow'
import type { FollowChoice } from '@capi/shared/subscription-follow'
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
import type { Rhythm } from '@capi/shared/new-subscription'
import { PlanCard, PlanFigure } from './PlanCard'
import { PrepaidTermControl } from './PrepaidTermControl'
import { RhythmList } from './RhythmList'

/** The rhythm shown first: the one chosen, else what the expense suggests. */
function firstRhythm(value: FollowChoice, suggested: number | null): Rhythm {
  if (value.cadence) return value.cadence
  return value.termMonths || suggested ? 'prepaid' : 'monthly'
}

/**
 * « Abonnement » of the transaction editor (#784): « Nouvel abonnement »
 * filled in from the expense (#1263), its card, its rhythm and, paid
 * upfront, its term. « Suivre » puts the choice in the editor's draft,
 * saved by « Enregistrer »; « Ne plus suivre » takes it out.
 */
export function FollowScreen({
  item,
  value,
  onChange,
}: {
  /** The transaction as the draft has it (its amount and day). */
  item: TransactionDto
  value: FollowChoice
  /** The choice made: the screen is left. */
  onChange: (value: FollowChoice) => void
}) {
  const today = currentDay()
  const suggested = item.prepaidSuggestion?.termMonths ?? null
  const [rhythm, setRhythm] = useState(() => firstRhythm(value, suggested))
  const [termMonths, setTermMonths] = useState(
    value.termMonths ?? suggested ?? DEFAULT_TERM,
  )
  const followed = value.cadence !== null || value.termMonths !== null
  const amountCents = -item.amountCents
  const figures = planFigures({
    rhythm,
    amountCents,
    termMonths,
    from: item.bookingDate,
    today,
    after: true,
  })
  const name = item.recurringItem?.name ?? displayLabel(item)
  const prepaid = rhythm === 'prepaid'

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
        <RhythmList value={rhythm} onPick={setRhythm} />
        {prepaid && (
          <PrepaidTermControl
            value={termMonths}
            amountCents={amountCents}
            onChange={setTermMonths}
          />
        )}
      </SheetScroll>
      <FormSheetFooter>
        <Button
          type="button"
          className={FORM_SHEET_KEY}
          onClick={() =>
            onChange(
              prepaid
                ? { cadence: null, termMonths }
                : { cadence: rhythm, termMonths: null },
            )
          }
        >
          <CheckIcon aria-hidden strokeWidth={2.6} />
          {followed ? 'Valider' : 'Suivre'}
        </Button>
        {followed && (
          <Button
            type="button"
            variant="danger"
            ghost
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
