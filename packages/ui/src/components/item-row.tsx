import { ChevronDownIcon, ChevronRightIcon } from 'lucide-react'
import { Slot } from 'radix-ui'
import * as React from 'react'

import { cn } from '../lib/utils'

/* ============================================================================
 * ITEM ROW
 *
 * The one list row of direction E (#1101): a disc, the name on one line, at
 * most one short line under it, the amount on the right, then a chevron when
 * the row opens something. No divider: rows are spaced, and a row that
 * stands alone can be its own white card (`variant="card"`). Before it, the
 * same row was drawn by fourteen local components (Row, AccountRow,
 * CategoryRow, HoldingRow, AssetRow, LineRow…).
 * ========================================================================= */

type ItemRowOwnProps = {
  /** The disc in front (an `IconDisc`, a `CategoryIcon`). */
  leading?: React.ReactNode
  /** The name, on one line, cut with « … ». */
  title: React.ReactNode
  /** The name takes two lines before it is cut (a setting, a category). */
  wrapTitle?: boolean
  /** One short line under the name: a few words or icons, never a sentence. */
  subtitle?: React.ReactNode
  /** The line under the name is names, read whole: it wraps, never cut. */
  wrapSubtitle?: boolean
  /** The figure on the right, never cut. */
  amount?: React.ReactNode
  /** Under the amount, right-aligned (a warning, a share). */
  amountNote?: React.ReactNode
  /**
   * A bar under the name and the amount (E's subscription and category
   * rows): the amount then sits on the name's line, the short line under
   * the bar.
   */
  meter?: React.ReactNode
  /**
   * The amount sits on the name's line, so the short line under them has the
   * whole width (a date and where it comes from, #1555), as in the app.
   */
  amountOnTitle?: boolean
  /** After the amount, before the chevron (a state disc, a button). */
  trailing?: React.ReactNode
  /**
   * `right` opens a screen, `down` folds out (turned up when `open`), `none`
   * draws nothing. Default: `down` when `open` is set, `right` for a link or
   * a button, `none` for a static row.
   */
  chevron?: 'right' | 'down' | 'none'
  /** A row that folds out: sets `aria-expanded` and turns the chevron. */
  open?: boolean
  /**
   * `default`: a 44px target. `compact`: a dense, read-only line (a report,
   * a sheet's lines), at least 36px.
   */
  density?: 'default' | 'compact'
  /** `plain` sits inside a card; `card` is its own white card (E). */
  variant?: 'plain' | 'card'
  /** Render as its single child (a router link). */
  asChild?: boolean
}

type ItemRowProps = ItemRowOwnProps &
  Omit<React.ComponentProps<'button'>, 'title'>

type Body = Pick<
  ItemRowOwnProps,
  | 'title'
  | 'wrapTitle'
  | 'subtitle'
  | 'wrapSubtitle'
  | 'amount'
  | 'amountNote'
  | 'meter'
  | 'amountOnTitle'
>

const shown = (node: React.ReactNode) =>
  node != null && node !== false && node !== ''

/**
 * ItemRow
 * A button when it has `onClick` or `open`, its child with `asChild`, a
 * plain block otherwise.
 *
 * @example
 * <li>
 *   <ItemRow
 *     leading={<IconDisc color={c.color} monogram={c.name} />}
 *     title={c.name}
 *     subtitle="le 27 déc."
 *     amount="84 €"
 *     onClick={() => open(c.id)}
 *   />
 * </li>
 */
function ItemRow({
  leading,
  title,
  wrapTitle,
  subtitle,
  wrapSubtitle,
  amount,
  amountNote,
  meter,
  amountOnTitle = false,
  trailing,
  chevron,
  open,
  density = 'default',
  variant = 'plain',
  asChild = false,
  className,
  children,
  onClick,
  ...props
}: ItemRowProps) {
  const interactive = asChild || onClick !== undefined || open !== undefined
  const Comp: React.ElementType = asChild
    ? Slot.Root
    : interactive
      ? 'button'
      : 'div'
  const body = {
    title,
    wrapTitle,
    subtitle,
    wrapSubtitle,
    amount,
    amountNote,
    meter,
  }
  return (
    <Comp
      data-slot="item-row"
      data-density={density}
      {...(Comp === 'button' ? { type: 'button' } : {})}
      {...(open !== undefined ? { 'aria-expanded': open } : {})}
      onClick={onClick}
      className={cn(
        rowClasses({ interactive, density, variant, open }),
        className,
      )}
      {...props}
    >
      {asChild ? <Slot.Slottable>{children}</Slot.Slottable> : null}
      {leading}
      {shown(meter) || amountOnTitle ? (
        <MeterBody {...body} />
      ) : (
        <PlainBody {...body} />
      )}
      {trailing}
      <Mark
        mark={
          chevron ??
          (open !== undefined ? 'down' : interactive ? 'right' : 'none')
        }
        open={open}
      />
    </Comp>
  )
}

function rowClasses({
  interactive,
  density,
  variant,
  open,
}: {
  interactive: boolean
  density: NonNullable<ItemRowOwnProps['density']>
  variant: NonNullable<ItemRowOwnProps['variant']>
  open?: boolean
}) {
  const compact = density === 'compact'
  return cn(
    'flex w-full items-center text-left text-sm',
    compact ? 'min-h-9 gap-2' : 'min-h-11 gap-3 px-2 py-2',
    variant === 'card'
      ? 'card-surface rounded-card px-3 py-2.5'
      : !compact && 'rounded-lg',
    interactive &&
      'focus-visible:ring-ring cursor-pointer transition-colors outline-none focus-visible:ring-2',
    // A dense line keeps its 44px target outside its box, no hover.
    interactive && compact && 'touch-hitbox relative rounded-sm',
    interactive && !compact && 'hover:bg-muted/60 focus-visible:bg-muted/60',
    interactive && variant === 'card' && 'hover:bg-card',
    open && variant === 'plain' && 'bg-muted/40',
  )
}

/** The name on one line cut with « … », or on two with `wrapTitle`. */
const nameClasses = (wrapTitle?: boolean) =>
  wrapTitle ? 'line-clamp-2 leading-snug hyphens-auto' : 'block truncate'

/** Name and amount on one line, the bar if any, then the short line. */
function MeterBody({
  title,
  wrapTitle,
  subtitle,
  wrapSubtitle,
  amount,
  amountNote,
  meter,
}: Body) {
  return (
    <span className={cn('block min-w-0 flex-1', shown(meter) && 'space-y-1')}>
      <span
        className={cn(
          'flex min-w-0 items-baseline gap-x-3',
          // With too little room for a word, the amount goes under it.
          wrapTitle && 'flex-wrap justify-end',
        )}
      >
        <span
          className={cn(
            'min-w-0 font-medium',
            nameClasses(wrapTitle),
            wrapTitle ? 'flex-[1_1_90px]' : 'flex-1',
          )}
        >
          {title}
        </span>
        {shown(amount) && (
          <span className="shrink-0 font-semibold whitespace-nowrap tabular-nums">
            {amount}
          </span>
        )}
      </span>
      {shown(meter) && <span className="block">{meter}</span>}
      {(shown(subtitle) || shown(amountNote)) && (
        <span className="text-muted-foreground flex min-w-0 items-center justify-between gap-3 text-xs">
          {wrapSubtitle ? (
            <span className="min-w-0">{subtitle}</span>
          ) : (
            <Subtitle>{subtitle}</Subtitle>
          )}
          {shown(amountNote) && (
            <span className="shrink-0 whitespace-nowrap tabular-nums">
              {amountNote}
            </span>
          )}
        </span>
      )}
    </span>
  )
}

/**
 * The name and its short line on the left, cut with … when they don't fit
 * (the name on its second line with `wrapTitle`);
 * the amount and its note on the right, never cut.
 */
function PlainBody({
  title,
  wrapTitle,
  subtitle,
  wrapSubtitle,
  amount,
  amountNote,
}: Body) {
  return (
    <>
      <span className="block min-w-0 flex-1">
        <span className={cn('font-medium', nameClasses(wrapTitle))}>
          {title}
        </span>
        {shown(subtitle) && (
          <span className="text-muted-foreground block text-xs">
            {wrapSubtitle ? subtitle : <Subtitle>{subtitle}</Subtitle>}
          </span>
        )}
      </span>
      {(shown(amount) || shown(amountNote)) && (
        <span className="block shrink-0 text-right">
          {shown(amount) && (
            <span className="block font-semibold whitespace-nowrap tabular-nums">
              {amount}
            </span>
          )}
          {shown(amountNote) && (
            <span className="block text-xs whitespace-nowrap tabular-nums">
              {amountNote}
            </span>
          )}
        </span>
      )}
    </>
  )
}

function Mark({
  mark,
  open,
}: {
  mark: NonNullable<ItemRowOwnProps['chevron']>
  open?: boolean
}) {
  if (mark === 'right')
    return (
      <ChevronRightIcon
        aria-hidden
        className="text-muted-foreground size-4 shrink-0"
      />
    )
  if (mark === 'down')
    return (
      <ChevronDownIcon
        aria-hidden
        className={cn(
          'text-muted-foreground size-4 shrink-0 transition-transform',
          open && 'rotate-180',
        )}
      />
    )
  return null
}

/** The short line: words and small icons, on one line, cut with « … ». */
function Subtitle({ children }: { children: React.ReactNode }) {
  if (!shown(children)) return null
  return (
    <span className="flex min-w-0 items-center gap-1 overflow-hidden whitespace-nowrap [&_svg]:size-[0.85em] [&_svg]:shrink-0 [&>span:last-child]:truncate">
      {children}
    </span>
  )
}

export { ItemRow, type ItemRowProps }
