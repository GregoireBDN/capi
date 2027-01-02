import { cn, Meter } from '@capi/ui'
import type { ReactNode } from 'react'

/**
 * « Rangées vives » (the owner, 2026-12-18, #1094 / #1095): a card filled
 * from the left with a vivid tint of `color` as far as `value` (0 to 1),
 * like the dashboard's budget rows. One component for every page that
 * draws them (the owner's rule: no copy). Its content goes on top of the
 * fill; an icon there sits on an `OnFillDisc`.
 */
export function VividCard({
  value,
  color,
  label,
  valueText,
  tint,
  className,
  children,
}: {
  /** How far the fill goes, 0 to 1; null draws no fill. */
  value: number | null
  color: string
  /** What the fill measures, for screen readers. */
  label: string
  valueText?: string
  /** `flat`: a paler fill, on a page kept calm (Crypto, #2006). */
  tint?: 'vivid' | 'flat'
  className?: string
  children: ReactNode
}) {
  return (
    <div className={cn('card-surface relative isolate rounded-2xl', className)}>
      {value !== null && (
        <Meter
          variant="backdrop"
          value={value}
          max={1}
          color={color}
          label={label}
          valueText={valueText}
          tint={tint}
        />
      )}
      {children}
    </div>
  )
}

/** On the fill, an icon or a badge sits on a white disc of its own. */
export function OnFillDisc({
  className,
  children,
}: {
  className?: string
  children: ReactNode
}) {
  return (
    <span
      className={cn(
        'bg-card relative grid shrink-0 place-items-center rounded-full',
        className,
      )}
    >
      {children}
    </span>
  )
}
