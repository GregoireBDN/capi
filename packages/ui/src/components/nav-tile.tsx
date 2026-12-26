import { MinusIcon, PlusIcon } from 'lucide-react'
import { Slot } from 'radix-ui'
import * as React from 'react'

import { cn } from '../lib/utils'

/* ============================================================================
 * TYPES
 * ========================================================================= */

/**
 * The hue of a tile's icon square, from the chart tokens (one hue per
 * page). Tinted like `CategoryIcon`: the square at 14 % of it, the glyph
 * nudged towards the text colour so it reads in light and dark.
 */
const NAV_TILE_TONES = {
  blue: 'var(--chart-1)',
  orange: 'var(--chart-2)',
  green: 'var(--chart-3)',
  amber: 'var(--chart-4)',
  pink: 'var(--chart-5)',
  violet: 'var(--chart-7)',
  muted: 'var(--chart-other)',
} as const

type NavTileTone = keyof typeof NAV_TILE_TONES

type NavTilesProps = React.ComponentProps<'ul'>

type NavTileProps = Omit<React.ComponentProps<'a'>, 'children'> & {
  /** The page's icon (a lucide icon element). */
  icon: React.ReactNode
  /** The page's name. */
  label: string
  /** The hue of the icon's square. */
  tone?: NavTileTone
  /**
   * A small green dot on the icon's corner (green: owed to the owner) when the page has
   * something waiting (people owe the owner money). Never a figure: every
   * tile keeps the same height (the owner, 2026-12-11, #888 follow-up).
   */
  dot?: boolean
  /** What the dot means, read by a screen reader. */
  dotLabel?: string
  /**
   * While the tiles are being sorted (#1475): a round mark on the card's
   * corner saying what a tap does, `add` (a solid « + ») or `remove` (a
   * quiet « − »).
   */
  mark?: 'add' | 'remove'
  /** Render the child (e.g. a router `Link`) instead of an `<a>`. */
  asChild?: boolean
  children?: React.ReactElement
}

/* ============================================================================
 * COMPONENTS
 * ========================================================================= */

/**
 * Nav Tiles
 * The grid of the phone's Menu screen (#709): large tiles, two a row on a
 * phone, three from `sm` up (KPI-like tiles are the one thing that shares a
 * row, DESIGN.md).
 */
function NavTiles({ className, children, ...props }: NavTilesProps) {
  return (
    <ul
      data-slot="nav-tiles"
      className={cn(
        'grid grid-cols-2 items-start gap-3 sm:grid-cols-3',
        className,
      )}
      {...props}
    >
      {React.Children.map(children, (child) =>
        child ? <li className="min-w-0">{child}</li> : null,
      )}
    </ul>
  )
}

/**
 * Nav Tile
 * One page: an opaque glass card, its icon in a tinted square, its name, and
 * at most a dot on the icon. The whole card is the link.
 */
function NavTile({
  icon,
  label,
  tone = 'muted',
  dot = false,
  dotLabel,
  mark,
  asChild = false,
  className,
  children,
  ...props
}: NavTileProps) {
  const Comp = asChild ? Slot.Root : 'a'
  const content = (
    <>
      <span
        aria-hidden
        className="relative flex size-[44px] shrink-0 items-center justify-center rounded-[12px] bg-[color-mix(in_srgb,var(--tile)_14%,transparent)] text-[color-mix(in_oklab,var(--tile)_78%,var(--foreground))] [&_svg]:size-[22px]"
        style={{ '--tile': NAV_TILE_TONES[tone] } as React.CSSProperties}
      >
        {icon}
        {dot && (
          <span
            data-slot="nav-tile-dot"
            className="ring-card absolute -top-1 -right-1 size-3 rounded-full bg-[var(--chart-3)] ring-2"
          />
        )}
      </span>
      <span
        data-slot="nav-tile-label"
        className="text-foreground text-[15px] leading-tight font-medium text-balance [overflow-wrap:normal]"
      >
        {label}
        {dot && dotLabel && <span className="sr-only"> · {dotLabel}</span>}
      </span>
      {mark && (
        <span
          aria-hidden
          data-slot="nav-tile-mark"
          data-mark={mark}
          className={cn(
            'absolute top-2 right-2 grid size-6 place-items-center rounded-full [&_svg]:size-3.5',
            mark === 'add'
              ? 'bg-primary text-primary-foreground'
              : 'bg-muted text-muted-foreground',
          )}
        >
          {mark === 'add' ? <PlusIcon /> : <MinusIcon />}
        </span>
      )}
    </>
  )
  return (
    <Comp
      data-slot="nav-tile"
      className={cn(
        'card-surface rounded-card relative flex min-h-[104px] w-full flex-col items-center justify-center gap-2 px-2 py-3 text-center no-underline select-none',
        'hover:bg-accent/40 active:translate-y-px',
        'focus-visible:ring-ring/50 outline-none focus-visible:ring-3',
        className,
      )}
      {...props}
    >
      {asChild && children
        ? React.cloneElement(children, undefined, content)
        : content}
    </Comp>
  )
}

/* ============================================================================
 * EXPORTS
 * ========================================================================= */

export { NAV_TILE_TONES, NavTile, NavTiles }
export type { NavTileProps, NavTilesProps, NavTileTone }
