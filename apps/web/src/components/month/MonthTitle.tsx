import { Button, cn, Popover, PopoverContent, PopoverTrigger } from '@capi/ui'
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from 'lucide-react'
import { useState } from 'react'
import { useTrailingUnder } from '#/components/app-shell'
import {
  currentMonth,
  formatMonth,
  formatShortMonth,
  shiftMonth,
} from '#/lib/calendar'
import { MonthPickerPanel, useMonthKeys } from './MonthNavigator'
import type { WholeYearEntry } from './MonthNavigator'

interface MonthTitleProps {
  /** Month shown (`YYYY-MM`). */
  month: string
  onMonthChange: (month: string) => void
  /** Latest month reachable; the current month (Europe/Paris) by default. */
  max?: string
}

interface MonthTitleLabelProps extends MonthTitleProps {
  /** Shown instead of the month (Opérations' « Toutes les dates »). */
  label?: string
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
 * The month as the page title's subtitle (Budget in E, the owner's « C ·
 * Titre et mois ensemble », 2026-12-15): primary text under the title,
 * opening the month picker. Its arrows are `MonthTitleKeys`, at the end of
 * the title's row; the page then has no month bar.
 */
export function MonthTitleLabel({
  month,
  onMonthChange,
  max: maxProp,
  label,
  allDates,
  wholeYear,
}: MonthTitleLabelProps) {
  const max = maxProp ?? currentMonth()
  const [open, setOpen] = useState(false)
  const select = (target: string) => {
    setOpen(false)
    // On a year (Bilan), every month leaves it, its January too.
    if (target !== month || wholeYear?.selected) onMonthChange(target)
  }
  const name = label ?? formatMonth(month)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-slot="month-title"
          aria-label={`${name}, ${wholeYear ? 'choisir un mois ou l’année' : 'choisir un mois'}`}
          className="text-primary focus-visible:ring-ring/50 pointer-coarse:touch-hitbox relative -mx-1 rounded-md px-1 text-sm font-semibold whitespace-nowrap capitalize outline-none focus-visible:ring-[3px] md:text-base"
        >
          <span className="@max-[330px]:hidden">{name}</span>
          <span aria-hidden className="hidden @max-[330px]:inline">
            {label ?? shortName(month)}
          </span>
          {/* The year is in the picker too: a hint that it opens. */}
          {wholeYear && (
            <ChevronDownIcon
              aria-hidden
              className="ml-0.5 inline size-[1em] align-[-0.15em]"
            />
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[min(15rem,calc(100vw-2rem))]"
        aria-label="Choisir un mois"
      >
        <MonthPickerPanel
          month={month}
          max={max}
          open={open}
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
      </PopoverContent>
    </Popover>
  )
}

/**
 * 26px keys, the touch area stays 44px (the owner's « B », 2026-12-18):
 * under the title, beside the month, when the title needs the row (#1206).
 */
export const SMALL_KEY =
  'size-[1.2rem] max-[360px]:size-[1.2rem] [&_svg]:size-[0.85rem] max-[360px]:[&_svg]:size-[0.85rem]'

/** A round primary key, 44px, faded when off (it keeps its shape). */
export const TITLE_KEY = cn(
  'bg-primary text-primary-foreground hover:bg-primary/90 size-[2rem] min-h-0 min-w-0 shrink-0 rounded-full [&_svg]:size-[1.2rem]',
  // 38px on the narrowest phones, the touch area stays 44px (DESIGN.md).
  'max-[360px]:size-[1.75rem] max-[360px]:[&_svg]:size-[1.05rem]',
  'disabled:bg-primary/40 disabled:opacity-100',
)

/**
 * ‹ › at the end of the title's row (`MonthTitleLabel`): the month before,
 * the month after (off past `max`), and ← / → on a keyboard. Small, beside
 * the month, when `PageHeader` puts them under a title that needs the row.
 */
export function MonthTitleKeys({
  month,
  onMonthChange,
  max: maxProp,
  off = false,
}: MonthTitleProps & {
  /** Both keys off (Opérations over « Toutes les dates »). */
  off?: boolean
}) {
  const small = useTrailingUnder()
  const key = small ? cn(TITLE_KEY, SMALL_KEY) : TITLE_KEY
  const max = maxProp ?? currentMonth()
  useMonthKeys({
    month,
    max: off ? '0000-00' : max,
    onMonthChange: off ? () => {} : onMonthChange,
  })
  return (
    <div
      role="group"
      aria-label="Mois"
      data-slot="month-title-keys"
      className={cn(
        'flex shrink-0 items-center gap-2 max-[360px]:gap-1',
        small && 'gap-1.5 max-[360px]:gap-1.5',
      )}
    >
      <Button
        iconOnly
        aria-label="Mois précédent"
        aria-keyshortcuts="ArrowLeft"
        disabled={off}
        className={key}
        onClick={() => onMonthChange(shiftMonth(month, -1))}
      >
        <ChevronLeftIcon />
      </Button>
      <Button
        iconOnly
        aria-label="Mois suivant"
        aria-keyshortcuts="ArrowRight"
        disabled={off || month >= max}
        className={key}
        onClick={() => onMonthChange(shiftMonth(month, 1))}
      >
        <ChevronRightIcon />
      </Button>
    </div>
  )
}
