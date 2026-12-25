import { MinusIcon, PlusIcon } from 'lucide-react'
import { RoundKey } from './EstimateCard'

/**
 * One value set by − / + keys, as the page's big figure (#1275): a share of
 * the key, what an envelope gives up. A short line under it says what is
 * left.
 */
export function StepFigure({
  value,
  note,
  color,
  less,
  more,
  onStep,
}: {
  /** « 25 % », « −40,00 € ». */
  value: string
  note: string
  color: string
  /** What − and + do, for screen readers; `off` greys the key. */
  less: { label: string; off: boolean }
  more: { label: string; off: boolean }
  onStep: (direction: 1 | -1) => void
}) {
  return (
    <div className="space-y-1 px-4 pt-2 pb-6">
      <div className="flex items-center justify-between gap-2">
        <RoundKey
          label={less.label}
          tone="light"
          color={color}
          disabled={less.off}
          onClick={() => onStep(-1)}
        >
          <MinusIcon />
        </RoundKey>
        <output
          aria-live="polite"
          className="font-figure min-w-0 flex-1 text-center text-[44px] leading-[64px] whitespace-nowrap tabular-nums max-[359px]:text-[34px]"
        >
          {value}
        </output>
        <RoundKey
          label={more.label}
          tone="light"
          color={color}
          disabled={more.off}
          onClick={() => onStep(1)}
        >
          <PlusIcon />
        </RoundKey>
      </div>
      <p className="text-muted-foreground text-center text-[16px] tabular-nums">
        {note}
      </p>
    </div>
  )
}
