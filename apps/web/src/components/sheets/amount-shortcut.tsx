import { Button } from '@capi/ui'
import { ArrowUpToLineIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export interface Shortcut {
  /** « Tout ajouter : 6 913,63 € », « Comme le mois dernier : 900 € ». */
  label: string
  icon?: LucideIcon
  disabled?: boolean
  onClick: () => void
}

/**
 * The key under a money panel's figure (#1631): types an amount already known
 * (all there is, last month's), which it says. The pale blue of the − and +
 * keys, an icon and a shadow: it reads as a key.
 */
export function AmountShortcut({
  label,
  icon: Icon = ArrowUpToLineIcon,
  disabled,
  onClick,
}: Shortcut) {
  return (
    <div className="flex justify-center pt-1 pb-3">
      <Button
        type="button"
        variant="secondary"
        pill
        disabled={disabled}
        onClick={onClick}
        className="text-primary hover:bg-[color-mix(in_srgb,var(--primary)_20%,var(--card))] active:bg-[color-mix(in_srgb,var(--primary)_26%,var(--card))] min-h-[46px] gap-[8px] [--control-fill:color-mix(in_srgb,var(--primary)_14%,var(--card))] [--control-shadow:var(--glass-shadow-md)] px-3 py-1 text-[17px] leading-tight font-semibold whitespace-normal tabular-nums max-[359px]:px-2 max-[359px]:text-[15px] [&_svg]:size-[19px]"
      >
        <Icon aria-hidden />
        {label}
      </Button>
    </div>
  )
}
