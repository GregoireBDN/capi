import type { StepKeys } from '@capi/shared/step-keys'
import { StepDisc } from './StepDisc'

/**
 * One value set by its two keys only, as a money card's big figure (#1275,
 * #1691): a share of the key, a margin, what an envelope gives up, someone's usual
 * part (#1879). The app's
 * `StepFigure`.
 */
export function StepFigure({
  label,
  value,
  ...keys
}: StepKeys & {
  /** The group's name for readers. */
  label: string
  /** « 25 % », « 40,00 € ». */
  value: string
}) {
  // « € » is smaller, as beside an amount typed.
  const euros = value.endsWith('€')
  return (
    <div
      role="group"
      aria-label={label}
      className="@container flex items-center justify-center gap-[14px]"
    >
      <StepDisc by={-1} {...keys} />
      <output
        aria-live="polite"
        className="font-figure flex h-[90px] items-baseline gap-[0.13em] text-center leading-[90px] whitespace-nowrap tabular-nums"
        // As big as the room between the two keys allows.
        style={{
          fontSize: `min(72px, calc((100cqi - 120px) * ${(2.3 / value.length).toFixed(3)}))`,
        }}
      >
        {euros ? value.slice(0, -1).trimEnd() : value}
        {euros && (
          <span className="text-muted-foreground text-[0.62em]">€</span>
        )}
      </output>
      <StepDisc by={1} {...keys} />
    </div>
  )
}
