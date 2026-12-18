import { SplitBar } from '@capi/ui'
import { CheckIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { EnvelopeDetailDto, EnvelopeEstimateDto } from '#/api/types.gen'
import { formatWholeEuros } from '#/lib/money'
import { EnvelopeTalkBar } from './EnvelopeTalkBar'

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
 * else the talk bar over the target (#1095) and « A payé ».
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
        <EnvelopeTalkBar
          heldCents={envelope.totalCents}
          targetCents={envelope.targetCents}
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
 * The top of an itemised envelope's page (« A · Deux chiffres », #1095:
 * the talk bar's three amounts overlapped): one bar without words, what is
 * paid in its colour, what is set aside paler, over its tint; under it
 * « ✓ Payé », « De côté » and « Reste » as real figures.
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
  const left = Math.max(target - paid - held, 0)
  const pale = `color-mix(in srgb, ${color} 55%, var(--card))`
  return (
    <>
      <SplitBar
        className="h-3"
        gap={false}
        total={Math.max(target, paid + held)}
        track="none"
        style={{
          background: `color-mix(in srgb, ${color} 16%, transparent)`,
        }}
        parts={[
          { key: 'paid', value: paid, color },
          { key: 'held', value: held, color: pale },
        ]}
      />
      <dl className="grid grid-cols-3 gap-2">
        <Figure
          label={
            <>
              <CheckIcon aria-hidden className="size-3.5" strokeWidth={3} />
              Payé
            </>
          }
          value={paid}
          dot={color}
        />
        <Figure label="De côté" value={held} dot={pale} />
        <Figure label="Reste" value={left} />
      </dl>
    </>
  )
}

function Figure({
  label,
  value,
  dot,
}: {
  label: ReactNode
  value: number
  /** The bar's colour for it, as a dot before its name. */
  dot?: string
}) {
  return (
    <div className="min-w-0">
      <dt className="text-muted-foreground flex items-center gap-1 text-[0.75rem]">
        {dot && (
          <span
            aria-hidden
            className="size-2 shrink-0 rounded-full"
            style={{ background: dot }}
          />
        )}
        {label}
      </dt>
      <dd className="text-lg font-bold whitespace-nowrap tabular-nums">
        {formatWholeEuros(value)}
      </dd>
    </div>
  )
}
