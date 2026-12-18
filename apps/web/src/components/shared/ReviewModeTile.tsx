import { Link } from '@tanstack/react-router'
import type { LinkProps } from '@tanstack/react-router'
import { NotebookPenIcon, RepeatIcon } from 'lucide-react'

/**
 * « Bilan »'s tile, also its switch between the month and the year (owner,
 * 2026-12-18: « pas un bouton retour, un bouton pour changer de mode »): the
 * page tile with a small white label under it naming the other mode
 * (« ⇄ Année » on the month, « ⇄ Mois » on the year).
 */
export function ReviewModeTile({
  mode,
  link,
}: {
  /** The mode shown now. */
  mode: 'month' | 'year'
  /** Where the other mode is. */
  link: Pick<LinkProps, 'to' | 'search'>
}) {
  return (
    <Link
      {...(link as LinkProps)}
      aria-label={mode === 'month' ? 'Voir l’année' : 'Voir le mois'}
      data-testid="review-mode-tile"
      className="focus-visible:ring-ring/50 relative mr-1 shrink-0 rounded-2xl pb-2 outline-none focus-visible:ring-[3px] max-[360px]:mr-0"
    >
      <span className="bg-primary text-primary-foreground grid size-12 place-items-center rounded-2xl shadow-[0_8px_18px_-10px_var(--primary)] max-[360px]:size-10 max-[360px]:rounded-xl [&_svg]:size-6">
        <NotebookPenIcon aria-hidden />
      </span>
      <span
        aria-hidden
        className="bg-card text-primary absolute bottom-0 left-1/2 inline-flex -translate-x-1/2 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[0.55rem] font-bold whitespace-nowrap shadow ring-1 ring-black/5 [&_svg]:size-2.5"
      >
        <RepeatIcon />
        {mode === 'month' ? 'Année' : 'Mois'}
      </span>
    </Link>
  )
}
