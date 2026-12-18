import { cn } from '@capi/ui'
import { ChevronRightIcon } from 'lucide-react'
import type { ReservesDto } from '#/api/types.gen'
import { EnvelopeAvatar } from '#/components/envelopes'
import { formatMonth } from '#/lib/calendar'
import { formatWholeEuros } from '#/lib/money'

/** The receipt's torn foot: one tooth every this many units of 100. */
const TOOTH = 4

/** The receipt's torn foot, in the card's colour. */
function TornEdge() {
  const teeth = 100 / TOOTH
  const path = Array.from({ length: teeth }, (_, i) => {
    const x = i * TOOTH
    return `L${x + TOOTH / 2} 4 L${x + TOOTH} 0`
  }).join(' ')
  return (
    <svg
      aria-hidden
      viewBox="0 0 100 4"
      preserveAspectRatio="none"
      className="fill-card block h-3 w-full"
    >
      <path d={`M0 0 ${path} Z`} />
    </svg>
  )
}

/** One line of the receipt: the reserve, a dotted leader, what it gets. */
function ReceiptLine({
  reserve,
}: {
  reserve: ReservesDto['reserves'][number]
}) {
  return (
    <li className="flex items-center gap-2">
      <EnvelopeAvatar
        envelope={reserve}
        size="sm"
        className="max-[360px]:hidden"
      />
      <span className="min-w-0 truncate">{reserve.name}</span>
      <span
        aria-hidden
        className="border-muted-foreground/40 min-w-4 flex-1 translate-y-1 border-b-2 border-dotted"
      />
      <span className="font-bold whitespace-nowrap tabular-nums">
        {formatWholeEuros(reserve.plannedCents)}
      </span>
    </li>
  )
}

/**
 * The top of Réserves as the month's bill (the owner's « A · L'addition »,
 * #1095: « une sorte d'addition… comme si je sortais d'un bar »): a
 * slightly tilted paper receipt, « Chaque mois » and the month on top, one
 * line per reserve with what it gets this month, the total (a tap opens
 * its sheet), and what all the reserves already hold stamped across the
 * foot in green. A torn edge closes it.
 */
export function PlanHead({
  plan,
  onMonthly,
}: {
  plan: ReservesDto
  onMonthly: () => void
}) {
  const monthly = plan.monthlyCents !== null && plan.monthlyCents > 0
  const given = plan.reserves.reduce((sum, r) => sum + r.plannedCents, 0)
  const rest = monthly ? Math.max(plan.monthlyCents! - given, 0) : 0
  const held = plan.reserves.reduce(
    (sum, r) => sum + Math.max(r.totalCents, 0),
    0,
  )
  return (
    <section
      aria-label="Chaque mois"
      className="mx-1 -rotate-1 drop-shadow-[0_10px_16px_rgb(15_23_42/0.14)]"
    >
      <div className="bg-card rounded-t-md px-4 pt-4 pb-2 font-mono text-[0.68rem]">
        <p className="text-center text-[0.75rem] font-extrabold tracking-[0.14em] uppercase">
          Chaque mois
        </p>
        <p className="text-muted-foreground text-center text-[0.55rem] capitalize">
          {formatMonth(plan.currentMonth)}
        </p>
        <ul className="mt-3 space-y-2">
          {plan.reserves.map((reserve) => (
            <ReceiptLine key={reserve.envelopeId} reserve={reserve} />
          ))}
          {rest > 0 && (
            <li className="text-muted-foreground flex items-center gap-2">
              <span className="min-w-0 truncate">À répartir</span>
              <span
                aria-hidden
                className="border-muted-foreground/40 min-w-4 flex-1 translate-y-1 border-b-2 border-dotted"
              />
              <span className="font-bold tabular-nums">
                {formatWholeEuros(rest)}
              </span>
            </li>
          )}
        </ul>
        <div
          aria-hidden
          className="border-muted-foreground/50 my-3 border-t-2 border-dashed"
        />
        <button
          type="button"
          onClick={onMonthly}
          aria-label={
            monthly
              ? `Total chaque mois ${formatWholeEuros(plan.monthlyCents!)}, régler`
              : 'Choisir le montant par mois'
          }
          className="focus-visible:ring-ring/50 -mx-1 flex w-[calc(100%+0.5rem)] items-center gap-2 rounded-lg px-1 py-1 text-left text-[0.95rem] font-extrabold outline-none focus-visible:ring-[3px]"
        >
          <span className="flex-1 tracking-[0.08em] uppercase">Total</span>
          <span className="whitespace-nowrap tabular-nums">
            {monthly ? formatWholeEuros(plan.monthlyCents!) : '—'}
          </span>
          <ChevronRightIcon
            aria-hidden
            className="text-muted-foreground size-4 shrink-0"
          />
        </button>
        {/* « De côté » (#1075), stamped over the foot of the bill. */}
        <p className="flex justify-end pt-2 pb-1">
          <span
            className={cn(
              'text-chart-delta-good border-chart-delta-good -rotate-6 rounded-lg border-[3px] px-2.5 py-1',
              'text-[0.62rem] font-extrabold tracking-[0.06em] whitespace-nowrap uppercase tabular-nums opacity-90',
            )}
          >
            Déjà de côté · {formatWholeEuros(held)}
          </span>
        </p>
      </div>
      <TornEdge />
    </section>
  )
}
