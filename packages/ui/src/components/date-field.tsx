'use client'

import { currentDay } from '@capi/shared/calendar'
import { canPickDay } from '@capi/shared/day-grid'
import { CalendarIcon } from 'lucide-react'
import * as React from 'react'

import { useIsMobile } from '../hooks/use-mobile'
import { formatCalendarDay } from '../lib/calendar-day'
import { fieldButtonSurface } from '../lib/field'
import { cn } from '../lib/utils'
import { Button } from './button'
import { DayGrid } from './day-grid'
import { Popover, PopoverContent, PopoverTrigger } from './popover'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from './sheet'

/* ============================================================================
 * TYPES
 * ========================================================================= */

type DateFieldProps = Omit<
  React.ComponentProps<'button'>,
  'value' | 'onChange' | 'children' | 'type' | 'title'
> & {
  /** The day as `YYYY-MM-DD`, `""` when none. */
  value: string
  /** The day picked as `YYYY-MM-DD`, `""` when cleared. */
  onChange: (value: string) => void
  /** The first day that can be picked (`YYYY-MM-DD`). */
  min?: string
  /** The last day that can be picked (`YYYY-MM-DD`), e.g. today. */
  max?: string
  /** Offers « Effacer » once a day is chosen (an optional field). */
  clearable?: boolean
  /** Today (`YYYY-MM-DD`); default: today in Europe/Paris. */
  today?: string
  /** Shown while no day is chosen. */
  placeholder?: string
  /** Writes the chosen day (default « 07/11/2026 »), e.g. in words in a row. */
  formatValue?: (day: string) => string
  /** The panel's title on phones, e.g. the field's label. */
  title?: string
}

/* ============================================================================
 * CALENDAR PANEL (shared by the popover and the bottom sheet)
 * ========================================================================= */

function DateFieldPanel({
  value,
  min,
  max,
  today,
  clearable,
  onCard = false,
  onPick,
}: {
  value: string
  min?: string
  max?: string
  today: string
  clearable?: boolean
  /** On the phone's blue sheet, the days lie on a white card (#1655). */
  onCard?: boolean
  onPick: (value: string) => void
}) {
  const todayAllowed = canPickDay(today, { min, max })

  return (
    <div className="flex flex-col gap-2">
      <div
        className={
          onCard
            ? 'rounded-card card-surface p-[10px] max-[389px]:px-1 max-[374px]:px-0'
            : undefined
        }
      >
        <DayGrid
          value={value}
          min={min}
          max={max}
          today={today}
          autoFocus
          onPick={onPick}
        />
      </div>
      {(todayAllowed || (clearable && value)) && (
        <div className="flex items-center justify-between gap-2 pt-1">
          {todayAllowed ? (
            <Button
              type="button"
              variant="primary"
              ghost
              onClick={() => onPick(today)}
            >
              Aujourd’hui
            </Button>
          ) : (
            <span />
          )}
          {clearable && value && (
            <Button
              type="button"
              variant="secondary"
              ghost
              onClick={() => onPick('')}
            >
              Effacer
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

/* ============================================================================
 * DATE FIELD
 * ========================================================================= */

/**
 * DateField (#488)
 * The app's date field, never the browser's: the day as `dd/mm/yyyy` in a
 * field that opens the app's `Calendar` in French (weeks from Monday) in a
 * popover, or a bottom sheet on phones. Its value is a calendar day
 * `YYYY-MM-DD` (`""` when none), never a `Date` moved by a time zone.
 * `min` / `max` bound it, « Aujourd’hui » picks today (Europe/Paris) and
 * `clearable` offers « Effacer ». A `FieldLabel htmlFor` names it.
 */
function DateField({
  value,
  onChange,
  min,
  max,
  clearable,
  today: todayProp,
  placeholder = 'jj/mm/aaaa',
  formatValue = formatCalendarDay,
  title = 'Choisir une date',
  className,
  disabled,
  id,
  ...props
}: DateFieldProps) {
  const isMobile = useIsMobile()
  const [open, setOpen] = React.useState(false)
  const today = todayProp ?? currentDay()
  const valueId = React.useId()

  // Opens on the chosen day (or today, or the first day offered), so the
  // arrows move from it at once; never on the month's ‹ button.
  const focusDay = (event: Event) => {
    const panel = event.currentTarget as HTMLElement
    const day =
      panel.querySelector<HTMLButtonElement>(
        '[data-selected=true] button:not(:disabled)',
      ) ??
      panel.querySelector<HTMLButtonElement>(
        '[data-today=true] button:not(:disabled)',
      ) ??
      panel.querySelector<HTMLButtonElement>('.rdp-day button:not(:disabled)')
    if (!day) return
    event.preventDefault()
    day.focus({ preventScroll: true })
  }

  const pick = (day: string) => {
    onChange(day)
    setOpen(false)
  }

  const trigger = (
    <button
      type="button"
      id={id}
      data-slot="date-field"
      disabled={disabled}
      aria-haspopup="dialog"
      {...props}
      aria-describedby={[valueId, props['aria-describedby']]
        .filter(Boolean)
        .join(' ')}
      className={cn(
        [
          // Like `Input`: same height, hollow, focus and invalid states;
          // lit while its calendar is open
          'flex h-9 w-full min-w-0 items-center justify-between gap-2',
          'px-3 py-1',
          fieldButtonSurface,
          value ? 'field-filled' : '',
          'aria-expanded:field-focus data-[state=open]:field-focus',
          'text-left text-base text-foreground md:text-sm',
          'disabled:pointer-events-none',
        ].join(' '),
        className,
      )}
    >
      <span
        id={valueId}
        className={cn(
          'truncate tabular-nums',
          !value && 'text-muted-foreground',
        )}
      >
        {value ? formatValue(value) : placeholder}
      </span>
      <CalendarIcon
        aria-hidden
        className="size-4 shrink-0 text-muted-foreground"
      />
    </button>
  )

  const panel = (
    <DateFieldPanel
      value={value}
      min={min}
      max={max}
      today={today}
      clearable={clearable}
      onCard={isMobile}
      onPick={pick}
    />
  )

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>{trigger}</SheetTrigger>
        <SheetContent
          side="bottom"
          onOpenAutoFocus={focusDay}
          // As tall as its content up to the screen, then it scrolls: never
          // cut off at the bottom.
          className="max-h-[calc(100svh-env(safe-area-inset-top)-0.5rem)] gap-0 overflow-y-auto rounded-t-2xl data-[side=bottom]:px-[max(1.25rem,env(safe-area-inset-left))] pt-3 data-[side=bottom]:pb-[calc(1.25rem+env(safe-area-inset-bottom))]"
        >
          <SheetHeader className="min-h-11 justify-center px-12 pt-0 pb-1 text-center">
            <SheetTitle className="text-base">{title}</SheetTitle>
            <SheetDescription className="sr-only">
              Choisissez un jour dans le calendrier.
            </SheetDescription>
          </SheetHeader>
          {/* 308px at least, seven days of 44px: past the sheet's room at 320px. */}
          <div className="mx-auto w-full max-w-[374px] max-[374px]:-mx-[calc((308px-100%)/2)] max-[374px]:w-auto">
            {panel}
          </div>
        </SheetContent>
      </Sheet>
    )
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        align="start"
        collisionPadding={12}
        className="max-h-(--radix-popover-content-available-height) w-[344px] overflow-y-auto p-3"
        onOpenAutoFocus={focusDay}
      >
        {panel}
      </PopoverContent>
    </Popover>
  )
}

/* ============================================================================
 * EXPORTS
 * ========================================================================= */

export { DateField, type DateFieldProps }
