import { IconDisc } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { CheckIcon } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { badgeSpot } from '@capi/shared/badge-walk'

/** What a panel is about: an icon, or a line's ticker, on its own colour. */
export interface MoneyBadge {
  color: string
  children: ReactNode
}

/** Several things asked for one after the other, each its own amount. */
export interface MoneyWalk {
  /** Each thing's badge, its name read out, ✓ once its amount is typed. */
  badges: readonly (MoneyBadge & { id: string; name: string; done: boolean })[]
  current: number
  /** A badge beside the current one goes straight to it. */
  onGo: (index: number) => void
}

/** On the card's top edge, the panel (or the page) as a ring around it. */
const ON_EDGE =
  'absolute -top-[38px] left-1/2 shadow-[0_0_0_7px_var(--badge-ring,var(--popover))]'

/** The same place for a badge that is a key (`IconBadgeField`). */
export const EDGE_BADGE = cn(ON_EDGE, '-translate-x-1/2')

/** What the panel is about, in the middle of the card's top edge. */
export function CardBadge({ badge }: { badge: MoneyBadge }) {
  return (
    <IconDisc
      size="hero"
      tone="solid"
      color={badge.color}
      className={cn(EDGE_BADGE, 'pointer-events-none')}
    >
      {badge.children}
    </IconDisc>
  )
}

/**
 * The badges of a walk (« Mes soldes », the owner's « Un par un », #1635): the
 * current one in the middle, the others smaller and paler beside it. The next
 * one slides to the middle.
 */
export function WalkBadges({ badges, current, onGo }: MoneyWalk) {
  return badges.map((badge, index) => (
    <WalkBadge
      key={badge.id}
      badge={badge}
      places={index - current}
      onGo={() => onGo(index)}
    />
  ))
}

const GLIDE = 'duration-300 ease-out motion-reduce:transition-none'
const SEEN = {
  always: '',
  wide: 'max-[359px]:invisible max-[359px]:opacity-0',
  never: 'invisible opacity-0',
} as const

function WalkBadge({
  badge,
  places,
  onGo,
}: {
  badge: MoneyWalk['badges'][number]
  /** How far after the current one it is, below zero before it. */
  places: number
  onGo: () => void
}) {
  const { shift, scale, seen } = badgeSpot(places)
  const here = places === 0
  return (
    <button
      type="button"
      aria-label={badge.done ? `${badge.name}, solde tapé` : badge.name}
      aria-current={here ? 'step' : undefined}
      tabIndex={here ? -1 : undefined}
      onClick={onGo}
      style={{
        transform: `translateX(calc(-50% + ${shift}px)) scale(${scale})`,
      }}
      className={cn(
        ON_EDGE,
        GLIDE,
        'rounded-full transition-[transform,opacity,visibility]',
        here ? 'pointer-events-none z-[1]' : 'cursor-pointer',
        SEEN[seen],
      )}
    >
      <IconDisc
        size="hero"
        tone="solid"
        color={badge.color}
        style={here ? undefined : paleOf(badge.color)}
        className={cn(GLIDE, 'transition-colors')}
      >
        {badge.children}
      </IconDisc>
      <span
        aria-hidden
        className={cn(
          'bg-done text-done-foreground absolute -right-[10px] -bottom-[10px] grid size-[42px] place-items-center rounded-full shadow-[0_0_0_6px_var(--card)] transition-[opacity,scale]',
          GLIDE,
          (here || !badge.done) && 'scale-50 opacity-0',
        )}
      >
        <CheckIcon strokeWidth={3} className="size-[24px]" />
      </span>
    </button>
  )
}

/** Opaque, unlike a tinted disc: the card's edge passes behind it. */
const paleOf = (color: string): CSSProperties => ({
  color: `color-mix(in oklab, ${color} 82%, var(--foreground))`,
  backgroundColor: `color-mix(in srgb, ${color} 28%, var(--card))`,
})
