import { SearchIcon } from 'lucide-react'
import { cn } from '@capi/ui'
import { setSearchOpen } from '#/lib/search-open'
import { ASK_CAPI, ASK_PILL } from './AskField'

/**
 * The dashboard's way to the assistant and the search (#1670, the owner's
 * « Un champ en haut », 2026-12-29): drawn as the panel's own field, which
 * takes its place. Once it has gone under a phone's folded header, that
 * header takes over with this same key, `small` (the owner, 2026-12-31).
 */
export function AskCapiKey({ small = false }: { small?: boolean }) {
  return (
    <button
      type="button"
      data-head-joins={small ? undefined : ''}
      aria-haspopup="dialog"
      onClick={() => setSearchOpen(true)}
      className={cn(
        ASK_PILL,
        'text-muted-foreground focus-visible:ring-ring/85 pr-[18px] text-left outline-none focus-visible:ring-3',
        small &&
          'touch-hitbox h-[38px] gap-[8px] px-[13px] text-[15.5px] whitespace-nowrap max-[360px]:text-[14px]',
      )}
    >
      <SearchIcon
        aria-hidden
        className={cn(
          'text-primary shrink-0',
          small ? 'size-[18px]' : 'size-5',
        )}
      />
      {ASK_CAPI}
    </button>
  )
}
