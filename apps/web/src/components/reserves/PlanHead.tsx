import { AnswerFigure } from '@capi/ui'
import type { ReservesDto } from '#/api/types.gen'
import { envelopeColor } from '#/components/envelopes'
import { formatWholeEuros } from '#/lib/money'

/** The ring's radius in a 36-unit box, so its length is about 100. */
const RADIUS = 15.9
const LENGTH = 2 * Math.PI * RADIUS
/** The gap between two reserves on the ring, in the same units. */
const GAP = 1.4

/**
 * The top of Réserves (the owner's « B · Anneau de côté », #1095): « Chaque
 * mois 600 € » is the page's big figure, a tap opens its sheet; before it
 * (left) « De côté » in the middle of a ring made of the reserves, each as long as
 * what it holds, in its colour. Under them the month's talk bar.
 */
export function PlanHead({
  plan,
  onMonthly,
}: {
  plan: ReservesDto
  onMonthly: () => void
}) {
  const monthly = plan.monthlyCents !== null && plan.monthlyCents > 0
  return (
    <AnswerFigure
      // The ring first, the figure beside it (the owner, 2026-12-18); the
      // figure keeps its size, measured on the whole width.
      className="space-y-4 px-1 [&>div:first-child]:flex-row-reverse [&>div:first-child]:gap-4 [&_button_span]:whitespace-nowrap"
      label="Chaque mois"
      value={monthly ? formatWholeEuros(plan.monthlyCents!) : '—'}
      onOpen={onMonthly}
      openLabel={
        monthly
          ? `Chaque mois ${formatWholeEuros(plan.monthlyCents!)}, régler`
          : 'Choisir le montant par mois'
      }
      aside={<SetAsideRing plan={plan} />}
    >
      <PlanBar plan={plan} />
    </AnswerFigure>
  )
}

/** « De côté » (#1075): what all the reserves hold, inside their ring. */
function SetAsideRing({ plan }: { plan: ReservesDto }) {
  const total = plan.reserves.reduce(
    (sum, r) => sum + Math.max(r.totalCents, 0),
    0,
  )
  const held = plan.reserves.filter((r) => r.totalCents > 0)
  const gap = held.length > 1 ? GAP : 0
  let start = 0
  return (
    <div className="relative size-[min(6rem,40cqi)] shrink-0">
      <svg
        aria-hidden
        viewBox="0 0 36 36"
        className="size-full -rotate-90"
        fill="none"
        strokeWidth={3.4}
      >
        <circle cx="18" cy="18" r={RADIUS} className="stroke-muted" />
        {total > 0 &&
          held.map((r) => {
            const length = (r.totalCents / total) * LENGTH
            const dash = Math.max(length - gap, 0.4)
            const offset = -start
            start += length
            return (
              <circle
                key={r.envelopeId}
                cx="18"
                cy="18"
                r={RADIUS}
                stroke={envelopeColor(r)}
                strokeDasharray={`${dash} ${LENGTH}`}
                strokeDashoffset={offset}
              />
            )
          })}
      </svg>
      <p className="absolute inset-0 grid place-content-center text-center">
        <span className="text-muted-foreground text-[0.6rem] leading-tight">
          de côté
        </span>
        <span className="text-[min(0.82rem,5.4cqi)] leading-tight font-bold whitespace-nowrap tabular-nums">
          {formatWholeEuros(total)}
        </span>
      </p>
    </div>
  )
}

/**
 * The month's talk bar (« Barre parlante », like the budget's): one thick
 * bar split in each reserve's colour by what it gets, its amount written
 * in its part, never narrower than its words. Nothing without a monthly
 * amount.
 */
function PlanBar({ plan }: { plan: ReservesDto }) {
  const monthly = plan.monthlyCents !== null && plan.monthlyCents > 0
  if (!monthly) return null
  const parts = plan.reserves.filter((r) => r.plannedCents > 0)
  const given = parts.reduce((sum, r) => sum + r.plannedCents, 0)
  const rest = Math.max(plan.monthlyCents! - given, 0)
  return (
    <div
      role="img"
      aria-label={[
        ...parts.map(
          (r) => `${r.name} ${formatWholeEuros(r.plannedCents)} par mois`,
        ),
        rest > 0 ? `${formatWholeEuros(rest)} à répartir` : null,
      ]
        .filter(Boolean)
        .join(', ')}
      // One white track behind the parts, so they read as one bar (the
      // owner, 2026-12-18).
      className="bg-card flex h-12 gap-1 overflow-hidden rounded-2xl p-1 text-sm font-bold whitespace-nowrap tabular-nums shadow-[var(--glass-edge),var(--glass-shadow-md)]"
    >
      {parts.map((r) => (
        <span
          key={r.envelopeId}
          aria-hidden
          className="flex min-w-max items-center rounded-xl px-3 text-white"
          style={{
            flex: `${r.plannedCents} 1 0%`,
            background: envelopeColor(r),
          }}
        >
          {formatWholeEuros(r.plannedCents)}
        </span>
      ))}
      {rest > 0 && (
        <span
          aria-hidden
          className="text-muted-foreground flex min-w-max items-center justify-end px-3 font-semibold"
          style={{ flex: `${rest} 1 0%` }}
        >
          {formatWholeEuros(rest)}
        </span>
      )}
    </div>
  )
}
