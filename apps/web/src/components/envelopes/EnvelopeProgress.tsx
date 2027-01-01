import { CheckIcon } from 'lucide-react'
import { progressParts, progressText } from '@capi/shared/envelopes'
import type { ProgressPart } from '@capi/shared/envelopes'
import { formatWholeEuros } from '@capi/shared/money'
import { cn } from '@capi/ui/lib/utils'
import type { EnvelopeDetailDto } from '#/api/types.gen'
import { ENVELOPE_COLOR } from './colors'

/** Solid for what is done, pale for what only waits, the card for the rest. */
const LOOKS: Record<ProgressPart['key'], { fill: string; white: boolean }> = {
  paid: { fill: ENVELOPE_COLOR, white: true },
  held: {
    fill: `color-mix(in srgb, ${ENVELOPE_COLOR} 35%, var(--card))`,
    white: false,
  },
  left: { fill: 'var(--card)', white: false },
}

/**
 * Under an envelope's big figure: its progress as one thick bar, « Payé »,
 * « De côté » and « Reste » written in their own part with their amount (the
 * owner, 2027-01-01). A part is never narrower than its words. Without an
 * estimate what is set aside is the solid part, and « A payé » is said under.
 */
export function EnvelopeProgress({
  envelope,
}: {
  envelope: EnvelopeDetailDto
}) {
  const itemised = envelope.estimate !== null
  return (
    <>
      {(itemised || envelope.targetCents !== null) && (
        <ProgressBar envelope={envelope} />
      )}
      {!itemised && envelope.paidCents !== 0 && (
        <p className="text-muted-foreground text-sm">
          A payé {formatWholeEuros(envelope.paidCents)}
        </p>
      )}
    </>
  )
}

function ProgressBar({ envelope }: { envelope: EnvelopeDetailDto }) {
  const parts = progressParts(envelope)
  const total = parts.reduce((sum, part) => sum + part.cents, 0)
  const left = parts.find((part) => part.key === 'left')?.cents ?? 0
  return (
    <div
      role="meter"
      aria-label="Sur l’objectif"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={total - left}
      aria-valuetext={progressText(parts)}
      data-slot="envelope-progress"
      className="flex h-16 gap-0.5 overflow-hidden rounded-[1.25rem] shadow-[var(--glass-shadow-md)]"
    >
      {parts.map((part, at) => {
        const look = LOOKS[at === 0 && part.key === 'held' ? 'paid' : part.key]
        return (
          <span
            key={part.key}
            aria-hidden
            className={cn(
              'flex min-w-max flex-col justify-center px-3 whitespace-nowrap transition-[flex-grow] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none max-[360px]:px-2',
              look.white && 'text-white',
            )}
            style={{
              flex: `${part.cents / total} 1 0%`,
              background: look.fill,
            }}
          >
            <span className="flex items-center gap-1 text-[0.65rem] leading-tight opacity-85">
              {part.label}
              {left === 0 && at === parts.length - 1 && (
                <CheckIcon className="size-3" strokeWidth={3} />
              )}
            </span>
            <span className="text-[0.95rem] leading-tight font-bold tabular-nums max-[360px]:text-[0.8rem]">
              {formatWholeEuros(part.cents)}
            </span>
          </span>
        )
      })}
    </div>
  )
}
