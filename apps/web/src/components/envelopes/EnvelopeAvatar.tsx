import { Meter } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { WalletIcon } from 'lucide-react'
import { categoryIconComponent } from '#/components/categories'
import type { MoneyBadge } from '#/components/sheets'
import { ENVELOPE_COLOR } from './colors'

type Size = 'sm' | 'md' | 'lg'

const SIZES: Record<Size, string> = {
  sm: 'size-7 [&_svg]:size-[0.8rem]',
  md: 'size-9 [&_svg]:size-4',
  lg: 'size-14 [&_svg]:size-7',
}

/** An envelope's icon on a tint of the one blue (#428, #1962). */
export function EnvelopeAvatar({
  envelope,
  size = 'md',
  color = ENVELOPE_COLOR,
  className,
}: {
  envelope: { icon: string | null }
  size?: Size
  /** Its shade, beside a bar that several envelopes share. */
  color?: string
  className?: string
}) {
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

/** An envelope on a money panel's card (#1631): its icon on full blue. */
export function envelopeBadge(envelope: { icon: string | null }): MoneyBadge {
  const Icon = categoryIconComponent(envelope.icon ?? 'piggy-bank')
  return {
    color: ENVELOPE_COLOR,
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

/** A thin gauge in the envelopes' blue, over its target (#428). */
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
