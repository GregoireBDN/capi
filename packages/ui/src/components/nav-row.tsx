import { ChevronRightIcon } from 'lucide-react'
import { Slot } from 'radix-ui'
import * as React from 'react'

import { cn } from '../lib/utils'

/* ============================================================================
 * TYPES
 * ========================================================================= */

/**
 * The hue of a row's icon square, from the chart tokens (one hue per
 * page). Tinted like `CategoryIcon`: the square at 14 % of it, the glyph
 * nudged towards the text colour so it reads in light and dark.
 */
const NAV_ROW_TONES = {
  blue: 'var(--chart-1)',
  orange: 'var(--chart-2)',
  green: 'var(--chart-6)',
  amber: 'var(--chart-4)',
  pink: 'var(--chart-5)',
  violet: 'var(--chart-7)',
  muted: 'var(--chart-other)',
} as const

type NavRowTone = keyof typeof NAV_ROW_TONES

type NavRowsProps = React.ComponentProps<'ul'>

type NavRowProps = Omit<React.ComponentProps<'a'>, 'children'> & {
  /** The page's icon (a lucide icon element). */
  icon: React.ReactNode
  /** The page's name. */
  label: string
  /** The hue of the icon's square. */
  tone?: NavRowTone
  /**
   * A small green dot on the icon's corner (green: owed to the owner) when the page has
   * something waiting (people owe the owner money). Never a figure: every
   * row stays the same (the owner, 2026-12-11, #888 follow-up).
   */
  dot?: boolean
  /** What the dot means, read by a screen reader. */
  dotLabel?: string
  /** Render the child (e.g. a router `Link`) instead of an `<a>`. */
  asChild?: boolean
  children?: React.ReactElement
}

/* ============================================================================
 * COMPONENTS
 * ========================================================================= */

/**
 * Nav Rows
 * The list of the Menu screen's pages (#1584): one row under the other, on a
 * phone and on a computer, each in its own card (the owner, 2026-12-28:
 * rows, an icon then the name, never two columns of tiles nor one block).
 */
function NavRows({ className, children, ...props }: NavRowsProps) {
  return (
    <ul
      data-slot="nav-rows"
      className={cn('flex flex-col gap-[10px]', className)}
      {...props}
    >
      {React.Children.map(children, (child) =>
        child ? <li className="min-w-0">{child}</li> : null,
      )}
    </ul>
  )
}

/**
 * Nav Row
 * One page: an opaque card, its icon in a tinted square, its name, a chevron,
 * and at most a dot on the icon. The whole card is the link. Under 360px the
 * name is a little smaller, so one long word (« Remboursements ») fits.
 */
function NavRow({
  icon,
  label,
  tone = 'muted',
  dot = false,
  dotLabel,
  asChild = false,
  className,
  children,
  ...props
}: NavRowProps) {
  const Comp = asChild ? Slot.Root : 'a'
  const content = (
    <>
      <span
        aria-hidden
        className="relative flex size-[40px] shrink-0 items-center justify-center rounded-[11px] bg-[color-mix(in_srgb,var(--tile)_14%,transparent)] text-[color-mix(in_oklab,var(--tile)_78%,var(--foreground))] [&_svg]:size-[20px]"
        style={{ '--tile': NAV_ROW_TONES[tone] } as React.CSSProperties}
      >
        {icon}
        {dot && (
          <span
            data-slot="nav-row-dot"
            className="ring-card absolute -top-1 -right-1 size-3 rounded-full bg-[var(--chart-3)] ring-2"
          />
        )}
      </span>
      <span
        data-slot="nav-row-label"
        className="text-foreground min-w-0 flex-1 leading-tight font-medium [overflow-wrap:normal] max-[359px]:text-[0.86rem]"
      >
        {label}
        {dot && dotLabel && <span className="sr-only"> · {dotLabel}</span>}
      </span>
      <ChevronRightIcon
        aria-hidden
        className="text-muted-foreground size-[20px] shrink-0"
      />
    </>
  )
  return (
    <Comp
      data-slot="nav-row"
      className={cn(
        'card-surface rounded-card flex min-h-[60px] w-full items-center gap-[12px] px-[12px] py-[8px] no-underline select-none',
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

export { NAV_ROW_TONES, NavRow, NavRows }
export type { NavRowProps, NavRowsProps, NavRowTone }
