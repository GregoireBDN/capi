import {
  cn,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
  useIsMobile,
} from '@capi/ui'
import { ChevronDownIcon } from 'lucide-react'
import { useState } from 'react'
import {
  currentMonth,
  formatMonth,
  formatShortMonth,
} from '@capi/shared/calendar'
import { useMonthKeys } from './MonthNavigator'
import { MonthPickerPanel } from './MonthPicker'
import type { WholeYearEntry } from './MonthPicker'

interface MonthTitleLabelProps {
  /** Month shown (`YYYY-MM`). */
  month: string
  onMonthChange: (month: string) => void
  /** Latest month reachable; the current month (Europe/Paris) by default. */
  max?: string
  /** First month of the page's own, when older than the operations. */
  first?: string
  /** The only months that can be picked (a person's « Les comptes »). */
  only?: ReadonlySet<string>
  /** Shown instead of the month (Opérations' « Toutes les dates »). */
  label?: string
  /** The label on the narrowest phones. */
  shortLabel?: string
  /** « Toutes les dates » in the picker, `onSelect` when it is picked. */
  allDates?: { selected: boolean; onSelect: () => void }
  /** « Toute l’année » in the picker (Bilan): `onSelect` with the year. */
  wholeYear?: WholeYearEntry
}

/** « Déc. 2026 »: the short month, capitalised, for the narrowest phones. */
function shortName(month: string): string {
  const text = formatShortMonth(month)
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/**
 * The month's name on a pale blue key. On a phone the key fades as the
 * page's header folds (`--fold`): in its one line the name stands alone.
 */
const KEY = cn(
  'text-primary pointer-coarse:touch-hitbox relative isolate px-2.5 text-sm font-semibold whitespace-nowrap capitalize outline-none',
  'before:bg-month-band before:absolute before:inset-x-0 before:-inset-y-[0.12rem] before:-z-10 before:rounded-full before:transition-colors',
  'hover:before:bg-primary/15 aria-expanded:before:bg-primary/15 focus-visible:before:ring-ring/50 focus-visible:before:ring-[3px]',
  'max-md:in-data-page-header:px-[calc(0.45rem*(1-var(--fold,0)))] max-md:in-data-page-header:before:opacity-[calc(1-var(--fold,0)*2.5)]',
)

/**
 * The month under a page's title: a key that opens the month picker, the
 * one way to another month (the owner, 2026-12-31: the ‹ › beside the title
 * « ça servira quasiment jamais, tout le monde aura envie de cliquer sur le
 * [mois] »). ← and → still move it on a keyboard.
 */
export function MonthTitleLabel({
  month,
  onMonthChange,
  max: maxProp,
  first,
  only,
  label,
  shortLabel = label,
  allDates,
  wholeYear,
}: MonthTitleLabelProps) {
  const max = maxProp ?? currentMonth()
  useMonthKeys({ month, max, onMonthChange, enabled: label === undefined })
  const [open, setOpen] = useState(false)
  const select = (target: string) => {
    setOpen(false)
    // On a year (Bilan), every month leaves it, its January too.
    if (target !== month || wholeYear?.selected) onMonthChange(target)
  }
  const name = label ?? formatMonth(month)
  const isMobile = useIsMobile()
  const trigger = (
    <button
      type="button"
      data-slot="month-title"
      aria-label={`${name}, ${wholeYear ? 'choisir un mois ou l’année' : 'choisir un mois'}`}
      className={KEY}
    >
      <span className="@max-[330px]:hidden">{name}</span>
      <span aria-hidden className="hidden @max-[330px]:inline">
        {shortLabel ?? shortName(month)}
      </span>
      {/* It opens: a ⌄ on every month under a title (owner, 2026-12-18). */}
      <ChevronDownIcon
        aria-hidden
        className="ml-0.5 inline size-[1em] align-[-0.15em]"
      />
    </button>
  )
  const panel = (
    <MonthPickerPanel
      month={month}
      max={max}
      first={first}
      only={only}
      open={open}
      large={isMobile}
      onSelect={select}
      allDates={
        allDates && {
          selected: allDates.selected,
          onSelect: () => {
            setOpen(false)
            allDates.onSelect()
          },
        }
      }
      wholeYear={
        wholeYear && {
          selected: wholeYear.selected,
          onSelect: (year) => {
            setOpen(false)
            wholeYear.onSelect(year)
          },
        }
      }
    />
  )

  // On a phone, a bottom sheet with its grabber, like the date fields
  // (owner's « A · Grille et deux touches », 2026-12-18); a popover on a
  // computer.
  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>{trigger}</SheetTrigger>
        <SheetContent
          side="bottom"
          className="gap-0 data-[side=bottom]:pt-[1.5rem] data-[side=bottom]:px-[max(1rem,env(safe-area-inset-left))] data-[side=bottom]:pb-[calc(1rem+env(safe-area-inset-bottom))]"
        >
          <SheetTitle className="sr-only">
            {wholeYear ? 'Choisir un mois ou l’année' : 'Choisir un mois'}
          </SheetTitle>
          <SheetDescription className="sr-only">
            Les mois avec des opérations portent un point.
          </SheetDescription>
          <div className="mx-auto w-full max-w-sm">{panel}</div>
        </SheetContent>
      </Sheet>
    )
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        align="start"
        // Off the window's edge when the month is at the line's end.
        collisionPadding={12}
        className="w-[min(15rem,calc(100vw-2rem))]"
        aria-label="Choisir un mois"
      >
        {panel}
      </PopoverContent>
    </Popover>
  )
}
