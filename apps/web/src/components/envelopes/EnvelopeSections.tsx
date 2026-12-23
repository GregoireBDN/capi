import {
  CalendarClockIcon,
  LandmarkIcon,
  MinusIcon,
  PlusIcon,
} from 'lucide-react'
import type { EnvelopeDetailDto } from '#/api/types.gen'
import { SectionTitle } from '#/components/shared'
import { formatWholeEuros } from '@capi/shared/money'
import { plural } from '@capi/shared/plural'
import type { AddOrWithdraw } from './AddWithdrawSheet'

const RING_RADIUS = 15.9
const RING_LENGTH = 2 * Math.PI * RING_RADIUS

/**
 * The goal beside the big figure (the owner, #1095: the tile moved the
 * icon away and left « un gros espace vide »; « le sur 600, il faut le
 * mettre à droite… que ça prenne plus de place »): a ring in the
 * envelope's colour filled as far as the figure goes, « sur » and the
 * target inside. Nothing without a target.
 */
export function TargetRing({
  envelope,
  cents,
  color,
}: {
  envelope: EnvelopeDetailDto
  /** The big figure's amount. */
  cents: number
  color: string
}) {
  const target = envelope.targetCents
  if (target === null || target <= 0) return null
  const share = Math.min(Math.max(cents / target, 0), 1)
  return (
    <div className="@container/ring relative size-[min(6.2rem,34cqi)] shrink-0">
      <svg
        aria-hidden
        viewBox="0 0 36 36"
        className="size-full -rotate-90"
        fill="none"
        strokeWidth={3.4}
        strokeLinecap="round"
      >
        <circle
          cx="18"
          cy="18"
          r={RING_RADIUS}
          stroke={color}
          strokeOpacity={0.16}
        />
        {share > 0 && (
          <circle
            cx="18"
            cy="18"
            r={RING_RADIUS}
            stroke={color}
            strokeDasharray={`${share * RING_LENGTH} ${RING_LENGTH}`}
          />
        )}
      </svg>
      <p className="absolute inset-0 grid place-content-center text-center leading-tight tabular-nums">
        <span className="text-muted-foreground text-[min(0.6rem,14cqi)]">
          sur
        </span>
        <span className="text-[min(0.8rem,19cqi)] font-bold whitespace-nowrap">
          {formatWholeEuros(target)}
        </span>
      </p>
    </div>
  )
}

/**
 * « Où est l'argent » (the owner's « A », #1095): one card per account
 * holding the envelope's money, its amount on the right; no bar, no
 * percentages.
 */
export function AccountsSection({ envelope }: { envelope: EnvelopeDetailDto }) {
  return (
    <section aria-labelledby="envelope-accounts" className="space-y-1.5">
      <SectionTitle id="envelope-accounts" title="Où est l’argent" />
      <ul className="space-y-2">
        {envelope.accounts.map((a) => (
          <li
            key={a.accountId}
            className="card-surface flex items-center gap-2.5 rounded-2xl px-3 py-2.5"
          >
            <span
              aria-hidden
              className="bg-muted text-muted-foreground grid size-9 shrink-0 place-items-center rounded-full"
            >
              <LandmarkIcon className="size-[0.8rem]" />
            </span>
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">
              {a.accountName}
            </span>
            <span className="shrink-0 text-sm font-bold whitespace-nowrap tabular-nums">
              {formatWholeEuros(a.amountCents)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * « Ajouter » and « Retirer » as two wide pills (the owner, #1095: « il
 * manque un peu de peps »): add solid in the envelope's colour, withdraw
 * in its tint.
 */
export function MoveButtons({
  color,
  canWithdraw,
  onMove,
}: {
  color: string
  canWithdraw: boolean
  onMove: (mode: AddOrWithdraw) => void
}) {
  return (
    <div className="flex gap-2.5 pt-1">
      {(
        [
          ['add', 'Ajouter', <PlusIcon key="i" />],
          ['withdraw', 'Retirer', <MinusIcon key="i" />],
        ] as const
      ).map(([mode, label, icon]) => (
        <button
          key={mode}
          type="button"
          disabled={mode === 'withdraw' && !canWithdraw}
          onClick={() => onMove(mode)}
          className="focus-visible:ring-ring flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl font-bold outline-none transition-transform duration-150 ease-out focus-visible:ring-2 active:scale-[0.97] disabled:opacity-40 motion-reduce:transition-none [&_svg]:size-5"
          style={
            mode === 'add'
              ? {
                  background: color,
                  color: 'white',
                  boxShadow: `0 10px 22px -14px ${color}`,
                }
              : {
                  background: `color-mix(in srgb, ${color} 14%, transparent)`,
                  color,
                }
          }
        >
          {icon}
          {label}
        </button>
      ))}
    </div>
  )
}

/**
 * What to put aside each month, written as a figure (the owner's « B · Un
 * chiffre de plus », #1095): « 42 € / mois » over « pendant 7 mois », in a
 * card with a calendar disc in the envelope's tint. Null when the plan has
 * no monthly amount (reached, no due date, date passed).
 */
export function MonthlyEffort({
  envelope,
  color,
}: {
  envelope: EnvelopeDetailDto
  color: string
}) {
  const { plan } = envelope
  if (
    envelope.targetCents === null ||
    plan.reached ||
    plan.targetDatePassed ||
    plan.requiredMonthlyCents === null ||
    plan.monthsLeft === null
  )
    return null
  return (
    <div className="card-surface flex items-center gap-3 rounded-2xl px-3 py-2.5">
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-full"
        style={{
          background: `color-mix(in srgb, ${color} 16%, transparent)`,
          color,
        }}
      >
        <CalendarClockIcon className="size-[0.8rem]" />
      </span>
      <p className="min-w-0 flex-1">
        <span className="block whitespace-nowrap">
          <span className="text-lg font-bold tabular-nums">
            {formatWholeEuros(plan.requiredMonthlyCents)}
          </span>
          <span className="text-muted-foreground text-sm"> / mois</span>
        </span>
        <span className="text-muted-foreground block text-xs">
          pendant {plural(plan.monthsLeft, 'mois', 'mois')}
        </span>
      </p>
    </div>
  )
}
