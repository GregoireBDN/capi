import { SearchField, SheetDock } from '@capi/ui'

/**
 * The picker's top and list once the search is in a phone's dock (#1212,
 * the owner's « D »; `data-docked` on the panel, set by `SheetDock`): the
 * top, empty, is gone; the list fills from the bottom, its groups the other
 * way up (the habits right above the thumb), and opens scrolled down.
 */
export const DOCKED = {
  top: '[&:not(:has(>:not([hidden])))]:hidden',
  list: [
    'min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain pb-6',
    'group-data-docked/sheet:flex group-data-docked/sheet:flex-col-reverse',
    'group-data-docked/sheet:[&>[role=radiogroup]]:flex',
    'group-data-docked/sheet:[&>[role=radiogroup]]:flex-col-reverse',
  ].join(' '),
}

/**
 * The category search: under the thumb, in the bottom dock of a phone's
 * stepped editor (#1212, the owner's « A · Dock en bas »); where it is
 * written elsewhere. Enter takes the first result, never submits the form.
 */
export function CategorySearch({
  query,
  onQueryChange,
  autoFocus,
  onEnter,
}: {
  query: string
  onQueryChange: (query: string) => void
  autoFocus?: boolean
  onEnter: () => void
}) {
  return (
    <SheetDock>
      <SearchField
        aria-label="Rechercher une catégorie"
        placeholder="Rechercher"
        autoFocus={autoFocus}
        value={query}
        onValueChange={onQueryChange}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return
          event.preventDefault()
          onEnter()
        }}
      />
    </SheetDock>
  )
}
