import { Button } from '@capi/ui'

export interface Shortcut {
  /** « Tout ajouter », « Comme le mois dernier · 900 € ». */
  label: string
  /** For screen readers, when the label is short of words. */
  name?: string
  disabled?: boolean
  onClick: () => void
}

/**
 * The small pale key under a money panel's figure (#1631): types an amount
 * already known (all there is, last month's).
 */
export function AmountShortcut({ label, name, disabled, onClick }: Shortcut) {
  return (
    <div className="flex justify-center pt-1 pb-3">
      <Button
        type="button"
        variant="secondary"
        pill
        disabled={disabled}
        aria-label={name}
        onClick={onClick}
        className="touch-hitbox text-primary min-h-[36px] bg-[color-mix(in_srgb,var(--primary)_10%,var(--card))] px-3 text-[15px] leading-none font-semibold whitespace-nowrap max-[359px]:px-2 max-[359px]:text-[14px] tabular-nums shadow-none"
      >
        {label}
      </Button>
    </div>
  )
}
