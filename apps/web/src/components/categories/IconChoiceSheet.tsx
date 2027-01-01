import {
  cn,
  SearchField,
  Sheet,
  SheetBar,
  SheetDescription,
  useIsMobile,
} from '@capi/ui'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { HalfSheetContent } from '#/components/sheets'

/** One mark to pick in the « Icône » sheet. */
export interface IconChoice {
  key: string
  /** Its name, read by screen readers (and drawn in a `labelled` section). */
  label: string
  /** Its disc. */
  mark: ReactNode
  selected: boolean
  onPick: () => void
}

export interface IconChoiceSection {
  /** Left out when the sheet has one section only. */
  title?: string
  choices: readonly IconChoice[]
  /** Draws each name under its disc (logos, suggestions). */
  labelled?: boolean
}

/**
 * The one way to choose an icon in the app (#1260; the owner's « B · Une
 * grille », #1217): a sheet with one search and one grid, over the panel
 * whose badge opened it. A pick closes it, and so does ‹ (#1707).
 */
export function IconChoiceSheet({
  open,
  onOpenChange,
  description,
  tabs,
  search,
  sections,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  description: string
  /** Over the search: which of two lists the sheet shows. */
  tabs?: ReactNode
  search: { label: string; placeholder: string; empty: string }
  /** What the sheet shows for a search ('' = everything). */
  sections: (query: string) => readonly IconChoiceSection[]
}) {
  const isMobile = useIsMobile()
  const [query, setQuery] = useState('')
  const change = (next: boolean) => {
    if (!next) setQuery('')
    onOpenChange(next)
  }
  const shown = open
    ? sections(query.trim()).filter((section) => section.choices.length > 0)
    : []
  return (
    <Sheet open={open} onOpenChange={change}>
      {/* One height whatever the search finds (the owner, 2026-12-19). */}
      <HalfSheetContent isMobile={isMobile} tall>
        <SheetBar title="Icône" onBack={() => change(false)} />
        <SheetDescription className="sr-only">{description}</SheetDescription>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 pt-1 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {tabs}
          <SearchField
            aria-label={search.label}
            placeholder={search.placeholder}
            autoComplete="off"
            value={query}
            onValueChange={setQuery}
          />
          {shown.map((section, index) => (
            <ChoiceGrid
              key={section.title ?? index}
              section={section}
              onPicked={() => change(false)}
            />
          ))}
          {shown.length === 0 && (
            <p className="text-muted-foreground px-1 text-sm">
              {search.empty} pour « {query.trim()} ».
            </p>
          )}
        </div>
      </HalfSheetContent>
    </Sheet>
  )
}

function ChoiceGrid({
  section,
  onPicked,
}: {
  section: IconChoiceSection
  onPicked: () => void
}) {
  return (
    <section className="space-y-2.5">
      {section.title && (
        <h3 className="text-primary px-1 text-xs font-bold tracking-wide uppercase">
          {section.title}
        </h3>
      )}
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-x-1 gap-y-3">
        {section.choices.map((choice) => (
          <li key={choice.key}>
            <button
              type="button"
              aria-pressed={choice.selected}
              aria-label={choice.label}
              title={section.labelled ? undefined : choice.label}
              onClick={() => {
                choice.onPick()
                onPicked()
              }}
              className="group flex w-full flex-col items-center gap-1 rounded-xl py-0.5 outline-none"
            >
              <span
                className={cn(
                  'rounded-full',
                  'group-focus-visible:ring-ring/50 group-focus-visible:ring-[3px]',
                  choice.selected &&
                    'ring-primary ring-offset-card ring-[2.5px] ring-offset-[3px]',
                )}
              >
                {choice.mark}
              </span>
              {section.labelled && (
                <span
                  aria-hidden
                  className="text-muted-foreground w-full truncate text-center text-[11.5px]"
                >
                  {choice.label}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
