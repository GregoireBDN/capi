import { CheckIcon, PiggyBankIcon } from 'lucide-react'
import type { EnvelopeDetailDto, EnvelopeEstimateDto } from '#/api/types.gen'
import { formatWholeEuros } from '#/lib/money'
import { Gauge } from './EnvelopeAvatar'

/** What an itemised envelope already counts: paid (any way) + held. */
export function estimateProgress(
  envelope: EnvelopeDetailDto,
  estimate: EnvelopeEstimateDto,
) {
  const paid = envelope.paidCents + estimate.paidOutsideCents
  return { paid, held: envelope.totalCents, done: paid + envelope.totalCents }
}

/** The big figure of an envelope's page: held, plus paid when itemised. */
export function heroCents(envelope: EnvelopeDetailDto): number {
  return envelope.estimate
    ? estimateProgress(envelope, envelope.estimate).done
    : envelope.totalCents
}

/**
 * Under the big figure: the paid / set aside bar and chips when itemised,
 * else the gauge over the target and « A payé ».
 */
export function EnvelopeProgress({
  envelope,
  color,
}: {
  envelope: EnvelopeDetailDto
  color: string
}) {
  if (envelope.estimate) {
    return (
      <EstimateProgress
        envelope={envelope}
        estimate={envelope.estimate}
        color={color}
      />
    )
  }
  return (
    <>
      {envelope.targetCents !== null && (
        <Gauge
          value={envelope.totalCents}
          max={envelope.targetCents}
          color={color}
        />
      )}
      {envelope.paidCents !== 0 && (
        <p className="text-muted-foreground text-sm">
          A payé {formatWholeEuros(envelope.paidCents)}
        </p>
      )}
    </>
  )
}

/**
 * The top of an itemised envelope's page (the owner's « B · Cartes
 * teintées »): one bar, what is paid in its colour then what is set aside
 * paler, over a tint; under it two chips, ✓ what is paid and a piggy bank
 * for what is set aside (the words only on hover and for screen readers).
 */
export function EstimateProgress({
  envelope,
  estimate,
  color,
}: {
  envelope: EnvelopeDetailDto
  estimate: EnvelopeEstimateDto
  color: string
}) {
  const { paid, held } = estimateProgress(envelope, estimate)
  const target = Math.max(1, envelope.targetCents ?? estimate.totalCents)
  const width = (cents: number) =>
    `${Math.min(Math.max(cents / target, 0), 1) * 100}%`
  const pale = `color-mix(in srgb, ${color} 55%, transparent)`
  return (
    <>
      <div
        aria-hidden
        className="flex h-2.5 w-full overflow-hidden rounded-full"
        style={{
          background: `color-mix(in srgb, ${color} 18%, transparent)`,
        }}
      >
        <span style={{ width: width(paid), background: color }} />
        <span style={{ width: width(held), background: pale }} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Chip
          color={color}
          disc={color}
          icon={<CheckIcon strokeWidth={3} />}
          label={formatWholeEuros(paid)}
          title="Payé"
        />
        <Chip
          color={color}
          disc={pale}
          icon={<PiggyBankIcon />}
          label={formatWholeEuros(held)}
          title="De côté"
        />
      </div>
    </>
  )
}

function Chip({
  color,
  disc,
  icon,
  label,
  title,
}: {
  color: string
  disc: string
  icon: React.ReactNode
  label: string
  /** Said by screen readers and on hover; the icon says it on screen. */
  title: string
}) {
  return (
    <span
      title={title}
      aria-label={`${title} ${label}`}
      className="flex items-center gap-1.5 rounded-full py-1 pr-3 pl-1 text-sm font-semibold whitespace-nowrap tabular-nums"
      style={{ background: `color-mix(in srgb, ${color} 12%, transparent)` }}
    >
      <span
        aria-hidden
        className="grid size-6 place-items-center rounded-full text-white [&_svg]:size-3.5"
        style={{ background: disc }}
      >
        {icon}
      </span>
      {label}
    </span>
  )
}
