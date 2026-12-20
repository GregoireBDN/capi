import { CheckIcon, ChevronRightIcon } from 'lucide-react'
import * as React from 'react'

import { cn } from '../lib/utils'

/* ============================================================================
 * TYPES
 * ========================================================================= */

type OptionGroupProps = React.ComponentProps<'div'> & {
  /** The group's title (« Habituels »), small capitals above its rows. */
  title: React.ReactNode
  /**
   * `rows` (default): one choice a line. `tiles`: `OptionTile`s four a
   * line (#1231), many choices in little room (the keyboard open).
   */
  layout?: 'rows' | 'tiles'
  /** The title for screen readers only (a search's results). */
  titleHidden?: boolean
}

type OptionTileProps = Omit<
  React.ComponentProps<'button'>,
  'children' | 'role'
> & {
  /** Drawn chosen: a ring of the primary colour round its disc. */
  selected?: boolean
  /** The disc: a `CategoryIcon`, drawn round and large here. */
  leading: React.ReactNode
  /** Under the disc, two short lines at most. */
  label: React.ReactNode
  /** Said to screen readers only (a habit's category): no room under it. */
  detail?: React.ReactNode
  /** A radio (default), or a button that opens something (« Autre »). */
  role?: 'radio' | 'button'
}

type OptionRowProps = Omit<React.ComponentProps<'button'>, 'children'> & {
  /** Drawn chosen: a solid raised tile of the primary colour and a check (#544). */
  selected?: boolean
  /** Before the label: an icon, a badge (`CategoryIcon`). */
  leading?: React.ReactNode
  label: React.ReactNode
  /** One line under the label. */
  detail?: React.ReactNode
  /** After the label, before the mark: a figure (« +40,00 € »). */
  trailing?: React.ReactNode
  /**
   * `check`: a check once chosen (default). `chevron`: a tap moves on, a
   * chevron on every row.
   */
  mark?: 'check' | 'chevron'
  /**
   * How the chosen row is drawn. `solid` (default): the primary key. `tint`:
   * a pale primary tint and a blue check disc, inside a white card (the
   * owner's « Lignes blanches », #1246: the accounts of an expense).
   */
  tone?: 'solid' | 'tint'
}

/* ============================================================================
 * COMPONENTS
 * ========================================================================= */

/**
 * Option Group
 * Rows of a list of choices under a title (#396: « Habituels », « Les plus
 * utilisées », « Toutes les catégories »).
 */
function OptionGroup({
  title,
  layout = 'rows',
  titleHidden = false,
  className,
  children,
  ...props
}: OptionGroupProps) {
  const id = React.useId()
  return (
    <div
      role="group"
      aria-labelledby={id}
      data-slot="option-group"
      className={cn('pb-1', className)}
      {...props}
    >
      <p
        id={id}
        className={cn(
          'text-muted-foreground px-4 pt-4 pb-1 text-[12px] font-semibold tracking-wide uppercase',
          titleHidden && 'sr-only',
        )}
      >
        {title}
      </p>
      <div
        className={cn(
          layout === 'tiles' &&
            'grid grid-cols-4 gap-x-1 gap-y-2 px-2.5 pt-1 pb-2',
        )}
      >
        {children}
      </div>
    </div>
  )
}

/** What ends an `OptionRow`: its chevron, or its check once chosen. */
function RowMark({
  mark,
  selected,
  solid,
}: {
  mark: 'check' | 'chevron'
  selected: boolean
  /** Chosen as the primary key (white marks). */
  solid: boolean
}) {
  if (mark === 'chevron')
    return (
      <ChevronRightIcon
        aria-hidden
        className={cn(
          'size-[18px] shrink-0',
          solid ? 'text-primary-foreground' : 'text-muted-foreground',
        )}
      />
    )
  if (!selected) return null
  if (solid)
    return (
      <CheckIcon
        aria-hidden
        strokeWidth={3}
        className="text-primary-foreground size-[20px] shrink-0"
      />
    )
  return (
    <span
      aria-hidden
      className="bg-primary text-primary-foreground grid size-[26px] shrink-0 place-items-center rounded-full"
    >
      <CheckIcon strokeWidth={3} className="size-[16px]" />
    </span>
  )
}

/**
 * Option Row
 * One choice of a list, the whole row a rounded tile at least 52px high:
 * what leads it, its label (and a line under it), a check once chosen. The
 * chosen row is a solid raised tile of the primary colour (`key-primary`, like
 * the header's buttons), seen at a glance in both themes (#544: a tint was
 * hardly visible). A radio (`role="radio"`) by default, in a
 * `role="radiogroup"` around the list.
 */
function OptionRow({
  selected = false,
  leading,
  label,
  detail,
  trailing,
  mark = 'check',
  tone = 'solid',
  className,
  role = 'radio',
  ...props
}: OptionRowProps) {
  const solid = selected && tone === 'solid'
  return (
    <button
      type="button"
      role={role}
      aria-checked={role === 'radio' ? selected : undefined}
      aria-pressed={role === 'button' ? selected : undefined}
      data-slot="option-row"
      data-selected={selected || undefined}
      className={cn(
        [
          'mx-1.5 flex min-h-[52px] w-[calc(100%-0.75rem)] min-w-0 items-center gap-3 rounded-xl px-2.5 py-1.5 text-left',
          'transition-colors outline-none',
          'focus-visible:ring-ring/50 focus-visible:ring-[3px] focus-visible:ring-inset',
          'disabled:pointer-events-none disabled:opacity-50',
        ].join(' '),
        solid && 'key-primary',
        selected && tone === 'tint' && 'flat-fill [--fill:var(--primary)]',
        !selected && 'hover:bg-muted/50 focus-visible:bg-muted/60',
        className,
      )}
      {...props}
    >
      {leading}
      <span className="min-w-0 flex-1">
        <span
          data-slot="option-label"
          className={cn(
            'block truncate text-[16px]',
            selected && 'font-semibold',
          )}
        >
          {label}
        </span>
        {detail && (
          <span
            data-slot="option-detail"
            className={cn(
              'block truncate text-[13px]',
              solid ? 'text-primary-foreground/80' : 'text-muted-foreground',
            )}
          >
            {detail}
          </span>
        )}
      </span>
      {trailing}
      <RowMark mark={mark} selected={selected} solid={solid} />
    </button>
  )
}

/**
 * Option Tile
 * One choice as a disc and its name under it (#1231, the owner's « A ·
 * Montant + raccourcis »), four a line in an `OptionGroup layout="tiles"`:
 * eight or more choices above a phone's keyboard, where rows show two. The
 * whole tile is the target (at least 44px); chosen, a ring round the disc.
 */
function OptionTile({
  selected = false,
  leading,
  label,
  detail,
  className,
  role = 'radio',
  ...props
}: OptionTileProps) {
  return (
    <button
      type="button"
      role={role}
      aria-checked={role === 'radio' ? selected : undefined}
      data-slot="option-tile"
      data-selected={selected || undefined}
      className={cn(
        [
          'group/tile flex min-h-[44px] min-w-0 flex-col items-center gap-1.5 rounded-xl px-0.5 pt-1 pb-1.5 text-center',
          'transition-colors outline-none',
          'focus-visible:ring-ring/50 focus-visible:ring-[3px]',
          'hover:bg-muted/50 disabled:pointer-events-none disabled:opacity-50',
          // The disc: large and round, whatever its own size.
          '[&_[data-slot=category-icon]]:size-[52px] [&_[data-slot=category-icon]]:rounded-full [&_[data-slot=category-icon]_svg]:size-[24px]',
          'data-selected:[&_[data-slot=category-icon]]:ring-primary data-selected:[&_[data-slot=category-icon]]:ring-offset-popover data-selected:[&_[data-slot=category-icon]]:ring-2 data-selected:[&_[data-slot=category-icon]]:ring-offset-2',
        ].join(' '),
        className,
      )}
      {...props}
    >
      {leading}
      <span
        data-slot="option-label"
        className={cn(
          'line-clamp-2 max-w-full text-[12px] leading-[1.15] hyphens-auto',
          selected && 'font-semibold',
        )}
      >
        {label}
      </span>
      {detail && (
        <span data-slot="option-detail" className="sr-only">
          {detail}
        </span>
      )}
    </button>
  )
}

/* ============================================================================
 * EXPORTS
 * ========================================================================= */

export {
  OptionGroup,
  OptionRow,
  OptionTile,
  type OptionGroupProps,
  type OptionRowProps,
  type OptionTileProps,
}
