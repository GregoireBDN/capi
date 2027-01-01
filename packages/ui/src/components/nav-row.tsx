import { ChevronRightIcon } from 'lucide-react'
import { Slot } from 'radix-ui'
import * as React from 'react'

import { cn } from '../lib/utils'
import { IconDisc } from './icon-disc'

/* ============================================================================
 * TYPES
 * ========================================================================= */

/** The colour of a row's tile, one for a whole block. */
const NAV_ROW_TONES = {
  pink: 'var(--chart-5)',
  blue: 'var(--primary)',
  violet: 'var(--chart-7)',
} as const

type NavRowTone = keyof typeof NAV_ROW_TONES

type NavRowsProps = React.ComponentProps<'ul'>

type NavRowProps = Omit<React.ComponentProps<'a'>, 'children'> & {
  /** The page's solid icon. */
  icon: React.ReactNode
  /** The page's name. */
  label: string
  /** The colour of the icon's tile, its block's. */
  tone: NavRowTone
  /**
   * A small green dot at the end of the row (green: owed to the owner) when
   * the page has something waiting. Never a figure (the owner, 2026-12-11).
   */
  dot?: boolean
  /** What the dot means, read by a screen reader. */
  dotLabel?: string
  /** Before the chevron: the count of « À faire ». */
  end?: React.ReactNode
  /** Render the child (e.g. a router `Link`) instead of an `<a>`. */
  asChild?: boolean
  children?: React.ReactElement
}

/* ============================================================================
 * COMPONENTS
 * ========================================================================= */

/**
 * Nav Rows
 * One block of the Menu (#1934, the owner's « Blocs, comme Réglages »,
 * 2027-01-01, in place of one card per page, #1584): an opaque card, its
 * pages one under the other. Name it with `aria-label`: it has no title.
 */
function NavRows({ className, children, ...props }: NavRowsProps) {
  return (
    <ul
      data-slot="nav-rows"
      className={cn(
        'card-surface rounded-card overflow-hidden py-[5px]',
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

/** The white icon on its solid rounded square, like Réglages' (#1643). */
function NavTile({
  tone,
  children,
}: {
  tone: NavRowTone
  children: React.ReactNode
}) {
  return (
    <IconDisc
      color={NAV_ROW_TONES[tone]}
      tone="solid"
      shape="tile"
      className="size-[34px] [&_svg]:size-[21px]"
    >
      {children}
    </IconDisc>
  )
}

/**
 * Nav Row
 * One page of a block: its tile, its name, at most a dot or a count, a
 * chevron. The whole row is the link, 47px high so that the Menu fits a
 * phone without scrolling. Under 360px the name is a little smaller, so one
 * long word (« Remboursements ») fits.
 */
function NavRow({
  icon,
  label,
  tone,
  dot = false,
  dotLabel,
  end,
  asChild = false,
  className,
  children,
  ...props
}: NavRowProps) {
  const Comp = asChild ? Slot.Root : 'a'
  const content = (
    <>
      <NavTile tone={tone}>{icon}</NavTile>
      <span
        data-slot="nav-row-label"
        className="text-foreground min-w-0 flex-1 leading-tight font-medium max-[359px]:text-[16.5px]"
      >
        {label}
        {dot && dotLabel && <span className="sr-only"> · {dotLabel}</span>}
      </span>
      {dot && (
        <span
          data-slot="nav-row-dot"
          aria-hidden
          className="size-[9px] shrink-0 rounded-full bg-[var(--chart-3)]"
        />
      )}
      {end}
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
        'flex min-h-[47px] w-full items-center gap-[13px] px-[14px] py-[4px] text-[19px] no-underline select-none',
        'hover:bg-glass-fill active:bg-glass-fill transition-colors',
        'focus-visible:bg-glass-fill focus-visible:ring-ring/50 outline-none focus-visible:ring-3 focus-visible:ring-inset',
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

export { NavRow, NavRows, NavTile }
export type { NavRowProps, NavRowsProps, NavRowTone }
