import { Link } from '@tanstack/react-router'
import type { LinkProps } from '@tanstack/react-router'
import { ChevronLeftIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/**
 * A sub-page's tile that is also its way back (owner, 2026-12-18: « un
 * bouton retour intégré à la pastille bleu foncé »): the page's icon on the
 * blue tile, a small white ‹ disc on its corner (light, the owner 16:28), the whole tile going
 * back to `back`.
 */
export function TileBack({
  icon,
  label,
  back,
}: {
  icon: ReactNode
  /** The parent page's name: « Retour à … ». */
  label: string
  back: Pick<LinkProps, 'to' | 'search'>
}) {
  return (
    <Link
      {...(back as LinkProps)}
      aria-label={`Retour à ${label}`}
      data-testid="tile-back"
      className="focus-visible:ring-ring/50 relative mr-1 shrink-0 rounded-2xl outline-none focus-visible:ring-[3px] max-[360px]:mr-0"
    >
      <span className="bg-primary text-primary-foreground grid size-12 place-items-center rounded-2xl shadow-[0_8px_18px_-10px_var(--primary)] max-[360px]:size-10 max-[360px]:rounded-xl [&_svg]:size-6">
        {icon}
      </span>
      <span
        aria-hidden
        className="bg-card text-primary absolute -bottom-1 -left-1 grid size-6 place-items-center rounded-full shadow ring-1 ring-black/5 [&_svg]:size-4"
      >
        <ChevronLeftIcon />
      </span>
    </Link>
  )
}
