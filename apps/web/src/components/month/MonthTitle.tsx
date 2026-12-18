import { Button, cn, Popover, PopoverContent, PopoverTrigger } from '@capi/ui'
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { useState } from 'react'
import {
  currentMonth,
  formatMonth,
  formatShortMonth,
  shiftMonth,
} from '#/lib/calendar'
import { MonthPickerPanel, useMonthKeys } from './MonthNavigator'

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
}: MonthTitleLabelProps) {
  const max = maxProp ?? currentMonth()
  const [open, setOpen] = useState(false)
  const select = (target: string) => {
    setOpen(false)
    if (target !== month) onMonthChange(target)
  }
  const name = label ?? formatMonth(month)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-slot="month-title"
          aria-label={`${name}, choisir un mois`}
          className="text-primary focus-visible:ring-ring/50 pointer-coarse:touch-hitbox relative -mx-1 rounded-md px-1 text-sm font-semibold whitespace-nowrap capitalize outline-none focus-visible:ring-[3px] md:text-base"
        >
          <span className="@max-[330px]:hidden">{name}</span>
          <span aria-hidden className="hidden @max-[330px]:inline">
            {label ?? shortName(month)}
          </span>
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
        />
      </PopoverContent>
    </Popover>
  )
}

/** A round primary key, 44px, faded when off (it keeps its shape). */
/** 26px keys, the touch area stays 44px (the owner's « B », 2026-12-18). */
const SMALL_KEY =
  'size-[1.2rem] max-[360px]:size-[1.2rem] [&_svg]:size-[0.85rem] max-[360px]:[&_svg]:size-[0.85rem]'

export const TITLE_KEY = cn(
  'bg-primary text-primary-foreground hover:bg-primary/90 size-[2rem] min-h-0 min-w-0 shrink-0 rounded-full [&_svg]:size-[1.2rem]',
  // 38px on the narrowest phones, the touch area stays 44px (DESIGN.md).
  'max-[360px]:size-[1.75rem] max-[360px]:[&_svg]:size-[1.05rem]',
  'disabled:bg-primary/40 disabled:opacity-100',
)

/**
 * ‹ › at the end of the title's row (`MonthTitleLabel`): the month before,
 * the month after (off past `max`), and ← / → on a keyboard.
 */
export function MonthTitleKeys({
  month,
  onMonthChange,
  max: maxProp,
  off = false,
  small = false,
}: MonthTitleProps & {
  /** Both keys off (Opérations over « Toutes les dates »). */
  off?: boolean
  /** Small keys beside the month, under a long title (Répartition's blocks). */
  small?: boolean
}) {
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

/**
 * The month with small ‹ › keys beside it, for under a title that can be
 * long (the owner's « flèches sous le titre », 2026-12-18): give it as the
 * `PageHeader` description and no `trailing`, so the title keeps the row.
 */
export function MonthTitleUnder({
  month,
  onMonthChange,
  max,
}: MonthTitleProps) {
  return (
    <span className="flex items-center gap-2.5">
      <MonthTitleLabel month={month} onMonthChange={onMonthChange} max={max} />
      <MonthTitleKeys
        month={month}
        onMonthChange={onMonthChange}
        max={max}
        small
      />
    </span>
  )
}
