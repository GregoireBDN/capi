import { SearchIcon } from 'lucide-react'
import { cn } from '@capi/ui'
import { setSearchOpen } from '#/lib/search-open'
import { ASK_CAPI, ASK_PILL } from './AskField'

/**
 * The dashboard's way to the assistant and the search (#1670, the owner's
 * « Un champ en haut », 2026-12-29): drawn as the panel's own field, which
 * takes its place.
 */
export function AskCapiKey() {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={() => setSearchOpen(true)}
      className={cn(
        ASK_PILL,
        'text-muted-foreground focus-visible:ring-ring/85 pr-[18px] text-left outline-none focus-visible:ring-3',
      )}
    >
      <SearchIcon aria-hidden className="text-primary size-5 shrink-0" />
      {ASK_CAPI}
    </button>
  )
}
