import { Meter } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { WalletIcon } from 'lucide-react'
import { categoryIconComponent } from '#/components/categories'
import type { MoneyBadge } from '#/components/sheets'
import { envelopeColor, FREE_COLOR } from './colors'

type Size = 'sm' | 'md' | 'lg'

const SIZES: Record<Size, string> = {
  sm: 'size-7 [&_svg]:size-[0.8rem]',
  md: 'size-9 [&_svg]:size-4',
  lg: 'size-14 [&_svg]:size-7',
}

/** An envelope's icon on a tint of its colour (#428). */
export function EnvelopeAvatar({
  envelope,
  size = 'md',
  className,
}: {
  envelope: { icon: string | null; color: string | null }
  size?: Size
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
      style={{
        color,
        backgroundColor: `color-mix(in srgb, ${color} 16%, var(--panel-tile, transparent))`,
      }}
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

/** « Libre »'s icon: a wallet, muted. */
export function FreeAvatar({
  size = 'md',
  className,
}: {
  size?: Size
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'bg-muted text-muted-foreground grid shrink-0 place-items-center rounded-full',
        SIZES[size],
        className,
      )}
    >
      <WalletIcon />
    </span>
  )
}

/** Stripes of « libre » (and of what is missing). */
export const HATCHED = `repeating-linear-gradient(135deg, color-mix(in srgb, ${FREE_COLOR} 45%, transparent) 0 3px, transparent 3px 6px)`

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
