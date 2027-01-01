import { Meter } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { WalletIcon } from 'lucide-react'
import { categoryIconComponent } from '#/components/categories'
import type { MoneyBadge } from '#/components/sheets'
import { envelopeColor, FREE_PALE } from './colors'

type Size = 'sm' | 'md' | 'lg'

const SIZES: Record<Size, string> = {
  sm: 'size-7 [&_svg]:size-[0.8rem]',
  md: 'size-9 [&_svg]:size-4',
  lg: 'size-14 [&_svg]:size-7',
}

/**
 * An envelope's icon on a tint of its colour (#428); `solid` as on the
 * gauge beside it: white on its arc's colour (the owner, 2027-01-01).
 */
export function EnvelopeAvatar({
  envelope,
  size = 'md',
  solid,
  className,
}: {
  envelope: { icon: string | null; color: string | null }
  size?: Size
  /** The full colour under a white icon. */
  solid?: string
  className?: string
}) {
  const color = envelopeColor(envelope)
  const Icon = categoryIconComponent(envelope.icon ?? 'piggy-bank')
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid shrink-0 place-items-center rounded-full',
        SIZES[size],
        className,
      )}
      style={
        solid
          ? { color: 'white', backgroundColor: solid }
          : {
              color,
              backgroundColor: `color-mix(in srgb, ${color} 16%, var(--panel-tile, transparent))`,
            }
      }
    >
      <Icon />
    </span>
  )
}

/** An envelope's icon alone (its page's header tile, #1095). */
export function EnvelopeIcon({
  envelope,
}: {
  envelope: { icon: string | null }
}) {
  const Icon = categoryIconComponent(envelope.icon ?? 'piggy-bank')
  return <Icon />
}

/** An envelope on a money panel's card (#1631): its icon and full colour. */
export function envelopeBadge(envelope: {
  icon: string | null
  color: string | null
}): MoneyBadge {
  const Icon = categoryIconComponent(envelope.icon ?? 'piggy-bank')
  return {
    color: envelopeColor(envelope),
    children: <Icon aria-hidden strokeWidth={1.9} />,
  }
}

/** « Libre »'s icon: a wallet, muted; `solid` as on the gauge beside it. */
export function FreeAvatar({
  size = 'md',
  solid = false,
  className,
}: {
  size?: Size
  solid?: boolean
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid shrink-0 place-items-center rounded-full',
        solid
          ? 'text-foreground dark:text-white'
          : 'bg-muted text-muted-foreground',
        SIZES[size],
        className,
      )}
      style={solid ? { backgroundColor: FREE_PALE } : undefined}
    >
      <WalletIcon />
    </span>
  )
}

/** A thin gauge in the envelope's colour, over its target (#428). */
export function Gauge({
  value,
  max,
  color,
  className,
}: {
  value: number
  max: number
  color: string
  className?: string
}) {
  return (
    <Meter
      value={value}
      max={max}
      color={color}
      size="lg"
      className={className}
    />
  )
}
