import { OptionRow } from '@capi/ui'
import { useId } from 'react'
import type { FollowCadence, TransactionDto } from '#/api/types.gen'
import { formatCents } from '#/lib/money'
import { addMonths, formatDayMonth, todayInParis } from './format'
import { PrepaidTermControl } from './PrepaidTermControl'

/** What the « Abonnement » screen chooses: one of the two, or neither. */
export interface FollowChoice {
  cadence: FollowCadence | null
  termMonths: number | null
}

const CADENCES: { value: FollowCadence; label: string }[] = [
  { value: 'monthly', label: 'Chaque mois' },
  { value: 'weekly', label: 'Chaque semaine' },
]

/** The value of the editor's « Abonnement » row (#784). */
export function followLabel(choice: FollowChoice): string {
  if (choice.termMonths) return `${choice.termMonths} mois`
  return CADENCES.find((c) => c.value === choice.cadence)?.label ?? 'Non'
}

/**
 * « Abonnement » of the transaction editor (#784, the owner's « A + B »,
 * in place of « Prépayé »): « Revient » follows the expense's series as a
 * monthly or weekly charge, even from this one charge; « Payé d'avance
 * pour » declares it prepaid (#314). One choice at a time, in the draft,
 * saved by « Enregistrer ».
 */
export function FollowScreen({
  item,
  value,
  onChange,
}: {
  /** The transaction as the draft has it (its amount and day). */
  item: TransactionDto
  value: FollowChoice
  onChange: (value: FollowChoice) => void
}) {
  const id = useId()
  const today = todayInParis()
  const amountCents = -item.amountCents
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p
          id={`${id}-label`}
          className="text-muted-foreground px-1 text-xs font-semibold tracking-wide uppercase"
        >
          Revient
        </p>
        <div
          role="radiogroup"
          aria-labelledby={`${id}-label`}
          className="bg-muted/40 overflow-hidden rounded-control py-1"
        >
          <OptionRow
            selected={value.cadence === null && value.termMonths === null}
            label="Non"
            onClick={() => onChange({ cadence: null, termMonths: null })}
          />
          {CADENCES.map((cadence) => (
            <OptionRow
              key={cadence.value}
              selected={value.cadence === cadence.value}
              label={
                <span className="flex items-baseline justify-between gap-3">
                  <span>{cadence.label}</span>
                  <span className="text-[15px] font-normal tabular-nums opacity-80">
                    {formatCents(amountCents)}
                  </span>
                </span>
              }
              onClick={() =>
                onChange({ cadence: cadence.value, termMonths: null })
              }
            />
          ))}
        </div>
      </div>
      <PrepaidTermControl
        value={value.termMonths}
        amountCents={amountCents}
        detail={(months) =>
          `Renouvellement le ${formatDayMonth(addMonths(item.bookingDate, months), today)}`
        }
        onChange={(termMonths) => onChange({ cadence: null, termMonths })}
      />
    </div>
  )
}
