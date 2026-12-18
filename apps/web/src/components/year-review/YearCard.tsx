import { Link } from '@tanstack/react-router'
import { CalendarRangeIcon, ChevronRightIcon } from 'lucide-react'
import { ROUTES } from '#/lib/routes'

/**
 * « Bilan de l’année » on Bilan (owner's « C · Pleine largeur », 2026-12-18):
 * a wide white card opening the year's review, built like « Demander à
 * l’IA » under it: a blue disc, « L’année 2026 » (one line on a phone), a chevron. No
 * chart nor figure (the owner, 2026-12-18: « pas de graphe dans année »):
 * the year's page says it.
 */
export function YearCard({ year }: { year: number }) {
  return (
    <Link
      to={ROUTES.yearReview}
      search={{ year }}
      aria-label={`Bilan de l’année ${year}`}
      className="card-surface rounded-card focus-visible:ring-ring/50 flex min-h-11 items-center gap-3 p-4 outline-none focus-visible:ring-[3px]"
    >
      <span className="bg-primary text-primary-foreground grid size-9 shrink-0 place-items-center rounded-full [&_svg]:size-[1.1rem]">
        <CalendarRangeIcon aria-hidden />
      </span>
      <span className="flex-1 font-semibold">
        L’année <span className="tabular-nums">{year}</span>
      </span>
      <ChevronRightIcon
        aria-hidden
        className="text-muted-foreground size-5 shrink-0"
      />
    </Link>
  )
}
