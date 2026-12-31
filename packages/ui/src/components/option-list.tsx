import { CheckIcon, ChevronRightIcon } from 'lucide-react'
import * as React from 'react'

import { cn } from '../lib/utils'

/* ============================================================================
 * TYPES
 * ========================================================================= */

type OptionGroupProps = React.ComponentProps<'div'> & {
  /**
   * The group's title: small capitals above rows (« Habituels »), a
   * section's title above tiles (« Remboursement de… »).
   */
  title: React.ReactNode
  /**
   * `rows` (default): one choice a line. `tiles`: `OptionTile`s, two a
   * line on a phone and three where there is room (#1834).
   */
  layout?: 'rows' | 'tiles'
  /** The title for screen readers only (a single group). */
  titleHidden?: boolean
}

type OptionTileProps = Omit<
  React.ComponentProps<'button'>,
  'children' | 'role'
> & {
  /** Drawn chosen: the whole tile in the primary colour. */
  selected?: boolean
  /** Its icon: a `CategoryIcon`, drawn alone, without its disc. */
  leading: React.ReactNode
  /** Under the icon, two short lines at most. */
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
          layout === 'tiles'
            ? 'px-5 pt-4 pb-2 text-[18px] font-bold tracking-tight'
            : 'text-muted-foreground px-4 pt-4 pb-1 text-[12px] font-semibold tracking-wide uppercase',
          titleHidden && 'sr-only',
        )}
      >
        {title}
      </p>
      {layout === 'tiles' ? (
        <div className="@container px-4 pb-2">
          <div className="grid grid-cols-2 gap-[9px] @min-[480px]:grid-cols-3">
            {children}
          </div>
        </div>
      ) : (
        <div>{children}</div>
      )}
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
 * One choice as a white tile of its own, its name beside its icon (#1834,
 * the owner's « je préfère que tout soit blanc », then « avec le label sur
 * le côté […] vraiment plus lisible »), in an `OptionGroup layout="tiles"`: many choices at a glance, with no disc
 * and no line between them. The whole tile is the target; chosen, it takes
 * the primary colour.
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
          'flex min-h-[56px] min-w-0 items-center gap-[10px] rounded-card py-[8px] pr-[10px] pl-[14px] text-left max-[359px]:gap-[8px] max-[359px]:pr-[6px] max-[359px]:pl-[10px]',
          'transition-[background-color,scale] outline-none active:scale-[0.97]',
          'focus-visible:ring-ring/50 focus-visible:ring-[3px]',
          'disabled:pointer-events-none disabled:opacity-50',
          // The icon alone: no disc behind it, whatever its own size.
          '[&_[data-slot=category-icon]]:size-[24px] [&_[data-slot=category-icon]]:shrink-0 [&_[data-slot=category-icon]]:bg-transparent! [&_[data-slot=category-icon]_svg]:size-[24px]',
        ].join(' '),
        selected
          ? 'key-primary [&_[data-slot=category-icon]]:text-current!'
          : 'card-surface hover:bg-muted/50',
        className,
      )}
      {...props}
    >
      {leading}
      <span
        data-slot="option-label"
        className={cn(
          'line-clamp-2 min-w-0 text-[16px] leading-[1.12] font-medium hyphens-auto max-[359px]:line-clamp-3 max-[359px]:text-[14px]',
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
