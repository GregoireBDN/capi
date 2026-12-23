import {
  cn,
  SearchField,
  Sheet,
  SheetBar,
  SheetContent,
  SheetDescription,
} from '@capi/ui'
import { ChevronRightIcon } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'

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

/** The « Icône » row of a form: the mark, the word, ›. It opens the sheet. */
export function IconChoiceRow({
  mark,
  label,
  disabled,
  onClick,
}: {
  mark: ReactNode
  /** Accessible name when « Icône » alone is not enough. */
  label?: string
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-haspopup="dialog"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'card-surface flex min-h-[56px] w-full items-center gap-3 rounded-card px-3 text-left',
        'focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px] disabled:opacity-50',
      )}
    >
      {mark}
      <span className="flex-1 text-sm font-medium">Icône</span>
      <ChevronRightIcon
        aria-hidden
        className="text-muted-foreground size-[18px]"
      />
    </button>
  )
}

/**
 * The one way to choose an icon in the app (#1260; the owner's « B · Une
 * grille », #1217): a sheet with one search and one grid. A pick closes it.
 */
export function IconChoiceSheet({
  open,
  onOpenChange,
  mark,
  description,
  search,
  sections,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The current choice, beside the title. */
  mark: ReactNode
  description: string
  search: { label: string; placeholder: string; empty: string }
  /** What the sheet shows for a search ('' = everything). */
  sections: (query: string) => readonly IconChoiceSection[]
}) {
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
      <SheetContent
        side="bottom"
        // The grid first: no keyboard over it until the search is tapped.
        // One height whatever the search finds (the owner, 2026-12-19).
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          ;(event.currentTarget as HTMLElement | null)?.focus()
        }}
        className="overflow-hidden data-[side=bottom]:h-[min(88dvh,calc(100dvh-var(--keyboard-inset,0px)-2rem))] data-[side=bottom]:pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        <SheetBar
          title={
            <span className="flex min-w-0 items-center gap-3">
              {mark}
              <span className="truncate">Icône</span>
            </span>
          }
        />
        <SheetDescription className="sr-only">{description}</SheetDescription>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 pt-1 pb-2">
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
      </SheetContent>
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
