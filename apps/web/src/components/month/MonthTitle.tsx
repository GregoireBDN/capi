import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
  useIsMobile,
} from '@capi/ui'
import { ChevronDownIcon } from 'lucide-react'
import { useState } from 'react'
import { currentMonth, formatMonth } from '@capi/shared/calendar'
import { shortMonthTitle } from '@capi/shared/month-picker'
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
  /** The months of the page's own data, when not the operations'. */
  withData?: ReadonlySet<string>
  /** The month that data stops in. */
  dataMonth?: string
  /** Shown instead of the month (Opérations' « Toutes les dates »). */
  label?: string
  /** « Toutes les dates » in the picker, `onSelect` when it is picked. */
  allDates?: { selected: boolean; onSelect: () => void }
  /** « Toute l’année » in the picker (Bilan): `onSelect` with the year. */
  wholeYear?: WholeYearEntry
}

/**
 * The month under a page's title, in plain blue words, no ground behind them:
 * they open the month picker, the one way to another month (the owner,
 * 2026-12-31: the ‹ › beside the title « ça servira quasiment jamais, tout le
 * monde aura envie de cliquer sur le [mois] »). ← and → still move it on a
 * keyboard.
 */
export function MonthTitleLabel({
  month,
  onMonthChange,
  max: maxProp,
  first,
  only,
  withData,
  dataMonth,
  label,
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
      className="text-primary focus-visible:ring-ring/50 pointer-coarse:touch-hitbox relative -mx-1 rounded-md px-1 text-sm font-semibold whitespace-nowrap outline-none focus-visible:ring-[3px]"
    >
      {/* Whole; short beside the folded title of the narrowest phones. */}
      <span className="group-data-[folded]/head:@max-[330px]:hidden">
        {name}
      </span>
      <span
        aria-hidden
        className="hidden group-data-[folded]/head:@max-[330px]:inline"
      >
        {label ?? shortMonthTitle(month)}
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
      withData={withData}
      dataMonth={dataMonth}
      open={open}
      large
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
  // (owner's « A · Grille et deux touches », 2026-12-18); on a
  // computer a dialog in the middle of the screen (the owner, 2026-12-31:
  // « un fond comme une modale », « au centre de l’écran »).
  const title = wholeYear ? 'Choisir un mois ou l’année' : 'Choisir un mois'
  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>{trigger}</SheetTrigger>
        <SheetContent
          side="bottom"
          className="gap-0 data-[side=bottom]:pt-[1.5rem] data-[side=bottom]:px-[max(1rem,env(safe-area-inset-left))] data-[side=bottom]:pb-[calc(1rem+env(safe-area-inset-bottom))]"
        >
          <SheetTitle className="sr-only">{title}</SheetTitle>
          <SheetDescription className="sr-only">
            Les mois avec des opérations portent un point.
          </SheetDescription>
          <div className="mx-auto w-full max-w-sm">{panel}</div>
        </SheetContent>
      </Sheet>
    )
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent aria-describedby={undefined} className="gap-3">
        <DialogTitle className="pr-[48px] pl-2 font-semibold">
          {title}
        </DialogTitle>
        <div>{panel}</div>
      </DialogContent>
    </Dialog>
  )
}
