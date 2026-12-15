import type { ReactNode } from 'react'

/**
 * A Budget section's title on the page, above its card (E, like the
 * dashboard's sections, 2026-12-15): bold, a step under the page title,
 * with what goes at its end (a total, « + Ajouter ») level with it.
 */
export function SectionTitle({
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
