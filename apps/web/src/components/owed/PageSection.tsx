import type { ReactNode } from 'react'

/** The white block of a list on the page, like Opérations' days (E). */
export const LIST_BLOCK = 'glass-card rounded-card space-y-0.5 px-1 py-1'

/**
 * A section's title on a person's page (E, #1179, like Budget's and the
 * dashboard's): bold, a step under the page title, with what goes at its
 * end (the section's sum) level with it.
 */
export function SectionHeading({
  id,
  title,
  end,
}: {
  id?: string
  title: ReactNode
  end?: ReactNode
}) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3 px-1">
      <h2 id={id} className="truncate leading-tight font-bold tracking-tight">
        {title}
      </h2>
      {end}
    </div>
  )
}

/**
 * One month of a list (« Les comptes »): its name and sum in small muted
 * words on the page, its rows in one white block.
 */
export function MonthBlock({
  title,
  total,
  children,
}: {
  title: string
  total?: ReactNode
  children: ReactNode
}) {
  return (
    <section aria-label={title}>
      <h3 className="text-muted-foreground flex items-baseline justify-between gap-3 px-2 pb-1.5 text-xs font-semibold">
        <span>{title}</span>
        {total != null && (
          <span className="whitespace-nowrap tabular-nums">{total}</span>
        )}
      </h3>
      <ul className={LIST_BLOCK}>{children}</ul>
    </section>
  )
}
