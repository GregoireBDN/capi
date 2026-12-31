import { SearchIcon } from 'lucide-react'
import { ASK_CAPI } from '@capi/shared/ask-capi'
import { cn } from '@capi/ui'
import { setSearchOpen } from '#/lib/search-open'
import { ASK_PILL } from './AskField'

const FIELD = cn(ASK_PILL, 'text-muted-foreground pr-[18px] text-left')

/**
 * The dashboard's way to the assistant and the search (#1670, the owner's
 * « Un champ en haut », 2026-12-29): drawn as the panel's own field, which
 * takes its place. A phone's folded header turns it into its magnifier
 * (`data-head-joins`, #1869).
 */
export function AskCapiKey() {
  return (
    <button
      type="button"
      data-head-joins
      aria-haspopup="dialog"
      onClick={() => setSearchOpen(true)}
      className={cn(
        FIELD,
        'focus-visible:ring-ring/85 outline-none focus-visible:ring-3',
      )}
    >
      <Inside />
    </button>
  )
}

/** Its picture, for the header to draw on its way (`globals.css`). */
export function AskCapiPill() {
  return (
    <div className={FIELD}>
      <Inside />
    </div>
  )
}

function Inside() {
  return (
    <>
      <SearchIcon aria-hidden className="text-primary size-5 shrink-0" />
      <span>{ASK_CAPI}</span>
    </>
  )
}
