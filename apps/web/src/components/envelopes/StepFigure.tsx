import { StepDisc } from '#/components/amount'
import type { StepKey } from '@capi/shared/step-keys'

/**
 * One value set by its two keys only, as a white card's big figure (#1275,
 * #1691): a share of the key, a margin, what an envelope gives up. A short
 * line under it says what is left. The app's `StepFigure`.
 */
export function StepFigure({
  label,
  value,
  note,
  less,
  more,
  onStep,
}: {
  /** The group's name for readers. */
  label: string
  /** « 25 % », « 40,00 € ». */
  value: string
  note: string
  less: StepKey
  more: StepKey
  onStep: (direction: 1 | -1) => void
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="card-surface rounded-card w-full px-3 pt-3 pb-4"
    >
      <div className="flex items-center gap-1">
        <StepDisc
          text={less.text}
          label={less.label}
          disabled={less.off}
          onClick={() => onStep(-1)}
        />
        <output
          aria-live="polite"
          className="font-figure @container min-w-0 flex-1 text-center leading-[68px] whitespace-nowrap tabular-nums"
        >
          <span
            style={{
              fontSize: `min(64px, ${(188 / value.length).toFixed(1)}cqi)`,
            }}
          >
            {value}
          </span>
        </output>
        <StepDisc
          text={more.text}
          label={more.label}
          disabled={more.off}
          onClick={() => onStep(1)}
        />
      </div>
      <p className="text-muted-foreground text-center text-[16px] tabular-nums">
        {note}
      </p>
    </div>
  )
}
