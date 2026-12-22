import {
  CATEGORY_ICON_NAMES,
  CATEGORY_ICONS,
  cn,
  isCategoryIconName,
  SearchField,
  Sheet,
  SheetBar,
  SheetContent,
  SheetDescription,
} from '@capi/ui'
import { ChevronRightIcon } from 'lucide-react'
import { useState } from 'react'
import { brandForName, searchBrands } from './brand-match'
import { markOf, markValue, SubscriptionMark } from './SubscriptionMark'
import type { MarkChoice } from './SubscriptionMark'

/**
 * « Icône » in the item's editor (#1217, « B · Une grille », the owner,
 * 2026-12-19): one row showing the mark, opening a sheet with one search
 * and one grid: the suggestions first (the initial, the logo found from the
 * name, the category's icon), then the logos, then the icons.
 */
export function IconField({
  name,
  value,
  color,
  categoryIcon,
  onChange,
}: {
  name: string
  /** The stored choice being edited; null is automatic. */
  value: string | null
  color: string
  /** The item's category icon, suggested first. */
  categoryIcon: string | null
  onChange: (value: string) => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          'card-surface flex min-h-[56px] w-full items-center gap-3 rounded-card px-3 text-left',
          'focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px]',
        )}
      >
        <SubscriptionMark name={name} icon={value} color={color} />
        <span className="flex-1 text-sm font-medium">Icône</span>
        <ChevronRightIcon
          aria-hidden
          className="text-muted-foreground size-[18px]"
        />
      </button>
      <IconSheet
        open={open}
        onOpenChange={setOpen}
        name={name}
        current={markOf(name, value)}
        color={color}
        categoryIcon={categoryIcon}
        onPick={(choice) => {
          onChange(markValue(choice))
          setOpen(false)
        }}
      />
    </>
  )
}

function sameChoice(a: MarkChoice, b: MarkChoice): boolean {
  return markValue(a) === markValue(b)
}

/** The first suggestions: the initial, the logo found, the category's icon. */
function suggestionsFor(
  name: string,
  categoryIcon: string | null,
  current: MarkChoice,
): MarkChoice[] {
  const list: MarkChoice[] = [{ kind: 'monogram' }]
  const found = brandForName(name)
  if (found) list.push({ kind: 'brand', brand: found })
  if (categoryIcon && isCategoryIconName(categoryIcon)) {
    list.push({ kind: 'icon', name: categoryIcon })
  }
  if (!list.some((choice) => sameChoice(choice, current))) list.push(current)
  return list
}

function labelOf(choice: MarkChoice): string {
  if (choice.kind === 'monogram') return 'Initiale'
  if (choice.kind === 'brand') return choice.brand.title
  return isCategoryIconName(choice.name)
    ? CATEGORY_ICONS[choice.name].label
    : choice.name
}

function normalized(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
}

function IconSheet({
  open,
  onOpenChange,
  name,
  current,
  color,
  categoryIcon,
  onPick,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  name: string
  current: MarkChoice
  color: string
  categoryIcon: string | null
  onPick: (choice: MarkChoice) => void
}) {
  const [query, setQuery] = useState('')
  const needle = normalized(query)
  const logos: MarkChoice[] = searchBrands(query).map((brand) => ({
    kind: 'brand',
    brand,
  }))
  const icons: MarkChoice[] = CATEGORY_ICON_NAMES.filter(
    (icon) =>
      !needle ||
      normalized(CATEGORY_ICONS[icon].label).includes(needle) ||
      icon.includes(needle),
  ).map((icon) => ({ kind: 'icon', name: icon }))
  const grid = (title: string, choices: MarkChoice[], labelled: boolean) =>
    choices.length > 0 && (
      <section className="space-y-2.5">
        <h3 className="text-primary px-1 text-xs font-bold tracking-wide uppercase">
          {title}
        </h3>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-x-1 gap-y-3">
          {choices.map((choice) => {
            const selected = sameChoice(choice, current)
            return (
              <li key={markValue(choice)}>
                <button
                  type="button"
                  aria-pressed={selected}
                  aria-label={labelOf(choice)}
                  onClick={() => onPick(choice)}
                  className="group flex w-full flex-col items-center gap-1 rounded-xl py-0.5 outline-none"
                >
                  <span
                    className={cn(
                      'rounded-full',
                      'group-focus-visible:ring-ring/50 group-focus-visible:ring-[3px]',
                      selected &&
                        'ring-primary ring-offset-card ring-[2.5px] ring-offset-[3px]',
                    )}
                  >
                    <SubscriptionMark
                      name={name}
                      color={color}
                      choice={choice}
                      size="lg"
                    />
                  </span>
                  {labelled && (
                    <span
                      aria-hidden
                      className="text-muted-foreground w-full truncate text-center text-[11.5px]"
                    >
                      {labelOf(choice)}
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      </section>
    )
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) setQuery('')
        onOpenChange(next)
      }}
    >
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
              <SubscriptionMark name={name} color={color} choice={current} />
              <span className="truncate">Icône</span>
            </span>
          }
        />
        <SheetDescription className="sr-only">
          Le logo, l’icône ou l’initiale de {name}.
        </SheetDescription>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 pt-1 pb-2">
          <SearchField
            aria-label="Chercher une marque ou une icône"
            placeholder="Marque ou icône"
            autoComplete="off"
            value={query}
            onValueChange={setQuery}
          />
          {!needle &&
            grid(
              'Suggestions',
              suggestionsFor(name, categoryIcon, current),
              true,
            )}
          {grid('Logos', logos, true)}
          {grid('Icônes', icons, false)}
          {needle && logos.length === 0 && icons.length === 0 && (
            <p className="text-muted-foreground px-1 text-sm">
              Aucun logo ni icône pour « {query.trim()} ».
            </p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
