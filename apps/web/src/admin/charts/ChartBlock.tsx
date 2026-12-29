import type { ReactNode } from 'react'
import { SectionTitle } from '#/components/shared'

/**
 * A chart of the admin (#1683): its title, its one figure and its legend are
 * on the page, only the drawing is in the card.
 */
export function ChartBlock({
  title,
  end,
  label,
  figure,
  pill,
  legend,
  children,
}: {
  title?: string
  /** At the far end of the title, or of the words over the figure. */
  end?: ReactNode
  /** The few words over the figure. */
  label?: ReactNode
  figure?: ReactNode
  /** Beside the figure: how to take it. */
  pill?: ReactNode
  legend?: ReactNode
  children?: ReactNode
}) {
  return (
    <section className="min-w-0">
      {title && <SectionTitle title={title} end={end} />}
      {figure && (
        <p className="mb-3 px-1">
          <span className="text-muted-foreground flex items-baseline justify-between gap-3 text-[0.75rem] leading-snug">
            {label}
            {!title && end}
          </span>
          <span className="flex flex-wrap items-center gap-x-3">
            <span className="font-figure text-[56px] whitespace-nowrap">
              {figure}
            </span>
            {pill}
          </span>
        </p>
      )}
      {children}
      {legend && <div className="mt-3 px-1">{legend}</div>}
    </section>
  )
}

export function Legend({
  items,
}: {
  items: readonly { name: string; color: string }[]
}) {
  return (
    <ul className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {items.map((item) => (
        <li key={item.name} className="flex items-center gap-1.5">
          <i
            aria-hidden
            className="size-2.5 rounded-full"
            style={{ background: item.color }}
          />
          {item.name}
        </li>
      ))}
    </ul>
  )
}
