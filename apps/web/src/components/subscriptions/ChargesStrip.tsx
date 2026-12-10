import { cn } from '@capi/ui'
import { formatCents } from '#/lib/money'
import { addDays, addMonths, formatDayMonth } from './format'

/** « 14 janv. »: the strip's days, never with their year (three in a row). */
const stripDay = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})

export type PlanCadence = 'monthly' | 'weekly'

/** One charge to come of a plan (#914), positive integer cents. */
export interface PlanCharge {
  date: string
  /** What is charged: the price less the credit used on it. */
  chargedCents: number
  /** The credit used on it. */
  creditCents: number
  /** The contact's part of it (#359), 0 when not shared. */
  shareCents: number
  /** Before today: already charged (a plan dated back). */
  past: boolean
}

/** Charges to come shown in the strip. */
export const PLAN_CHARGES_SHOWN = 3
/** Past charges shown before them, a plan dated back (#914). */
export const PLAN_PAST_SHOWN = 2

/**
 * The charges of a plan from its first one (#914), like the API: each
 * lowered by the credit left (`applyCredit`), the contact's part a rate of
 * what is charged or a fixed amount capped at it. A plan dated back shows
 * its last `PLAN_PAST_SHOWN` past charges (`past`), then `count` to come.
 */
export function planCharges({
  amountCents,
  creditCents,
  cadence,
  startsOn,
  share,
  today = startsOn,
  count = PLAN_CHARGES_SHOWN,
}: {
  amountCents: number
  creditCents: number
  cadence: PlanCadence
  startsOn: string
  share: { bps: number | null; amountCents: number | null } | null
  today?: string
  count?: number
}): PlanCharge[] {
  let credit = Math.max(creditCents, 0)
  const charges: PlanCharge[] = []
  let coming = 0
  // Bounded: a plan starts at most a year back (weekly: 53 charges).
  for (let i = 0; coming < count && i < 60 + count; i++) {
    const date =
      cadence === 'weekly' ? addDays(startsOn, 7 * i) : addMonths(startsOn, i)
    const used = Math.min(credit, Math.max(amountCents, 0))
    credit -= used
    const chargedCents = Math.max(amountCents, 0) - used
    const shareCents = !share
      ? 0
      : share.bps !== null
        ? Math.round((chargedCents * share.bps) / 10_000)
        : Math.min(share.amountCents ?? 0, chargedCents)
    const past = date < today
    if (!past) coming++
    charges.push({ date, chargedCents, creditCents: used, shareCents, past })
  }
  const past = charges.filter((charge) => charge.past)
  return [
    ...past.slice(-PLAN_PAST_SHOWN),
    ...charges.filter((charge) => !charge.past),
  ]
}

/**
 * The plan's next charges as bars (#914, « C · Les prochains
 * prélèvements »): the owner's part violet, the contact's green, the credit
 * used dashed on top; the amount charged above, the day below. A legend only
 * for the parts present.
 */
export function ChargesStrip({
  charges,
  today,
}: {
  charges: readonly PlanCharge[]
  today: string
}) {
  const max = Math.max(
    1,
    ...charges.map((charge) => charge.chargedCents + charge.creditCents),
  )
  const hasCredit = charges.some((charge) => charge.creditCents > 0)
  const hasShare = charges.some((charge) => charge.shareCents > 0)
  return (
    <figure
      aria-label="Prochains prélèvements"
      className="glass-card rounded-2xl p-3"
    >
      <ol className="flex items-end justify-around gap-3">
        {charges.map((charge) => (
          <li
            key={charge.date}
            className={cn(
              'flex min-w-0 flex-1 flex-col items-center gap-1',
              charge.past && 'opacity-55',
            )}
            aria-label={`${formatDayMonth(charge.date, today)} : ${formatCents(charge.chargedCents)}`}
          >
            <span className="text-sm font-semibold whitespace-nowrap tabular-nums">
              {formatCents(charge.chargedCents)}
            </span>
            <div
              aria-hidden
              className="flex h-24 w-9 flex-col justify-end overflow-hidden rounded-lg"
            >
              {charge.creditCents > 0 && (
                <div
                  className={cn(
                    'border-chart-6 border-2 border-dashed bg-[color-mix(in_srgb,var(--chart-6)_12%,transparent)]',
                    'rounded-t-lg',
                    charge.chargedCents === 0 && 'rounded-b-lg',
                  )}
                  style={{ height: `${(charge.creditCents / max) * 100}%` }}
                />
              )}
              <div
                className="bg-chart-7"
                style={{
                  height: `${((charge.chargedCents - charge.shareCents) / max) * 100}%`,
                }}
              />
              <div
                className="bg-chart-6"
                style={{ height: `${(charge.shareCents / max) * 100}%` }}
              />
            </div>
            <span className="text-muted-foreground text-xs whitespace-nowrap">
              {stripDay.format(new Date(`${charge.date}T00:00:00Z`))}
            </span>
          </li>
        ))}
      </ol>
      {(hasCredit || hasShare) && (
        <figcaption className="text-muted-foreground mt-3 flex justify-center gap-4 text-xs">
          <span className="flex items-center gap-1">
            <span aria-hidden className="bg-chart-7 size-2.5 rounded-full" />
            Moi
          </span>
          {hasShare && (
            <span className="flex items-center gap-1">
              <span aria-hidden className="bg-chart-6 size-2.5 rounded-full" />
              Partagé
            </span>
          )}
          {hasCredit && (
            <span className="flex items-center gap-1">
              <span
                aria-hidden
                className="border-chart-6 size-2.5 rounded-full border border-dashed"
              />
              Crédit
            </span>
          )}
        </figcaption>
      )}
    </figure>
  )
}
