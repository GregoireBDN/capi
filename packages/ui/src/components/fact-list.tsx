import * as React from 'react'

import { cn } from '../lib/utils'

/* ============================================================================
 * FACT LIST
 *
 * The details of a thing, label and value (#1101): what a sheet or an
 * unfolded row says about it. One component for the four local `Fact`s:
 * - `rows`: a label on the left, its value on the right, 44px lines (a
 *   sheet's facts);
 * - `tiles`: figures, a line each on a narrow card (label left, figure
 *   right), three tiles a row from 400px of card;
 * - `inline`: icons and a word or a figure, in a row's short line.
 * ========================================================================= */

type FactLayout = 'rows' | 'tiles' | 'inline'

const LayoutContext = React.createContext<FactLayout>('rows')

type FactListProps = React.ComponentProps<'dl'> & {
  layout?: FactLayout
}

function FactList({
  layout = 'rows',
  className,
  children,
  ...props
}: FactListProps) {
  const content = (
    <LayoutContext.Provider value={layout}>{children}</LayoutContext.Provider>
  )
  if (layout === 'inline') {
    return (
      <span
        data-slot="fact-list"
        data-layout={layout}
        className={cn(
          'inline-flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5',
          className,
        )}
      >
        {content}
      </span>
    )
  }
  if (layout === 'tiles') {
    // The card's width decides: a line each when narrow, tiles from 400px.
    return (
      <div className="@container/facts">
        <dl
          data-slot="fact-list"
          data-layout={layout}
          className={cn(
            'grid grid-cols-1 gap-1.5 @min-[400px]/facts:grid-cols-3 @min-[400px]/facts:gap-2',
            className,
          )}
          {...props}
        >
          {content}
        </dl>
      </div>
    )
  }
  return (
    <dl
      data-slot="fact-list"
      data-layout={layout}
      className={cn('bg-muted/40 rounded-control space-y-1 py-1', className)}
      {...props}
    >
      {content}
    </dl>
  )
}

type FactProps = {
  /** What the value is. In `inline`, the icon's accessible name. */
  label: string
  /** `inline`: the icon drawn instead of the label. */
  icon?: React.ReactNode
  /** `tiles`: a muted line under the figure (a date, a share). */
  note?: React.ReactNode
  /** Classes of the value (its colour). */
  valueClassName?: string
  className?: string
  children: React.ReactNode
}

function Fact({
  label,
  icon,
  note,
  valueClassName,
  className,
  children,
}: FactProps) {
  const layout = React.useContext(LayoutContext)
  if (layout === 'inline') {
    return (
      <span
        data-slot="fact"
        className={cn(
          'inline-flex items-center gap-1 whitespace-nowrap [&_svg]:size-3.5',
          className,
        )}
      >
        {icon && (
          <span role="img" aria-label={label} className="inline-flex">
            {icon}
          </span>
        )}
        <span className={valueClassName}>{children}</span>
      </span>
    )
  }
  if (layout === 'tiles') {
    return (
      <div
        data-slot="fact"
        className={cn(
          'bg-muted/50 flex min-w-0 items-center justify-between gap-3 rounded-lg px-3 py-2 @min-[400px]/facts:block',
          className,
        )}
      >
        <dt className="text-muted-foreground min-w-0 truncate">{label}</dt>
        <dd className="shrink-0 text-right @min-[400px]/facts:text-left">
          <span
            className={cn(
              'block text-sm font-semibold whitespace-nowrap tabular-nums',
              valueClassName,
            )}
          >
            {children}
          </span>
          {note != null && note !== false && (
            <span className="text-muted-foreground flex flex-wrap items-center justify-end tabular-nums @min-[400px]/facts:justify-start">
              {note}
            </span>
          )}
        </dd>
      </div>
    )
  }
  return (
    <div
      data-slot="fact"
      className={cn(
        'flex min-h-11 flex-wrap items-center justify-between gap-x-3 px-3 py-2 text-sm',
        className,
      )}
    >
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn('text-right', valueClassName)}>{children}</dd>
    </div>
  )
}

export { Fact, FactList, type FactLayout, type FactListProps, type FactProps }
