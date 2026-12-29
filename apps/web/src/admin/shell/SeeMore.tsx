import { ChevronDownIcon, ChevronRightIcon } from 'lucide-react'
import type { AdminPath } from '../paths'
import { AdminLink } from './AdminLink'

const LOOK =
  'bg-glass-fill hover:bg-muted focus-visible:ring-ring/50 pointer-coarse:touch-hitbox relative inline-flex shrink-0 items-center gap-0.5 rounded-full py-0.5 pr-1.5 pl-2.5 text-xs font-semibold whitespace-nowrap outline-none focus-visible:ring-[3px] [&_svg]:size-3.5'

/** « Voir plus » at a title's end: the page that has it all. */
export function SeeMore({ to }: { to: AdminPath }) {
  return (
    <AdminLink to={to} className={LOOK}>
      Voir plus
      <ChevronRightIcon aria-hidden />
    </AdminLink>
  )
}

/** « Voir plus » under a short list: the rest of it, in place. */
export function ShowMore({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={LOOK}>
      Voir plus
      <ChevronDownIcon aria-hidden />
    </button>
  )
}
