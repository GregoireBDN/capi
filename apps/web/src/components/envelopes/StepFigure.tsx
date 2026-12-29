import { StepDisc } from '#/components/amount'
import type { StepKeys } from '@capi/shared/step-keys'

/**
 * One value set by its two keys only, as a white card's big figure (#1275,
 * #1691): a share of the key, a margin, what an envelope gives up. A short
 * line under it says what is left. The app's `StepFigure`.
 */
export function StepFigure({
  label,
  value,
  note,
  ...keys
}: StepKeys & {
  /** The group's name for readers. */
  label: string
  /** « 25 % », « 40,00 € ». */
  value: string
  note: string
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="card-surface rounded-card w-full px-3 pt-3 pb-4"
    >
      <div className="@container flex items-center justify-center gap-[14px]">
        <StepDisc by={-1} {...keys} />
        <output
          aria-live="polite"
          className="font-figure text-center leading-[68px] whitespace-nowrap tabular-nums"
          // As big as the room between the two keys allows.
          style={{
            fontSize: `min(64px, calc((100cqi - 120px) * ${(2.3 / value.length).toFixed(3)}))`,
          }}
        >
          {value}
        </output>
        <StepDisc by={1} {...keys} />
      </div>
      <p className="text-muted-foreground text-center text-[16px] tabular-nums">
        {note}
      </p>
    </div>
  )
}
