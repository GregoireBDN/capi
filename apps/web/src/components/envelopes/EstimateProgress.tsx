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
 * The top of an itemised envelope's page (« B · Cartes teintées », then
 * « A · Barre parlante », #1095): one talk bar, ✓ what is paid in its
 * colour, then what is set aside paler, then « reste » in the track.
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
  return (
    <EnvelopeTalkBar
      paidCents={paid}
      heldCents={held}
      targetCents={envelope.targetCents ?? estimate.totalCents}
      color={color}
    />
  )
}
