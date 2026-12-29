import { addDays, daysBetween } from '@capi/shared/days'
import { Button, cn } from '@capi/ui'
import {
  CalendarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  XIcon,
} from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { MonthDays, monthOf } from './DayCalendar'
import { MonthHead } from './MonthHead'
import { longDay, shortDay, WeekDay } from './WeekDay'

/* Calendar days as `YYYY-MM-DD`, never through a time zone. */

function toDate(day: string): Date {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, date))
}

const format = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('fr-FR', { ...options, timeZone: 'UTC' })
const FULL_DAY = format({ weekday: 'short', day: 'numeric', month: 'short' })
const FULL_DAY_YEAR = format({
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

/** « Aujourd’hui », « Hier », « mer. 18 nov. » (the year when not this one). */
export function spokenDay(day: string, today: string): string {
  if (day === today) return 'Aujourd’hui'
  if (day === addDays(today, -1)) return 'Hier'
  return (
    day.slice(0, 4) === today.slice(0, 4) ? FULL_DAY : FULL_DAY_YEAR
  ).format(toDate(day))
}

/** A day's column: 44px targets at least, side by side. */
const TILE_MIN = 44

/**
 * Days a page shows: as many columns as fit, 5 to 7 (6 at 320px, 7 from
 * 375px).
 */
export function daysThatFit(width: number): number {
  return Math.max(5, Math.min(7, Math.floor(width / TILE_MIN)))
}

/**
 * The last day of the page that holds `day`: pages of `count` days end on
 * `today`, then every `count` days before it.
 */
export function pageEndFor(day: string, today: string, count: number): string {
  const back = Math.max(0, daysBetween(day, today))
  return addDays(today, -count * Math.floor(back / count))
}

/** How far a swipe goes before it turns the page (px). */
const SWIPE_PX = 40

/** The calendar's key: opens the month (a pale blue disc), or closes it. */
function CalendarToggle({
  open,
  onToggle,
}: {
  open: boolean
  onToggle: () => void
}) {
  const label = open ? 'Fermer le calendrier' : 'Choisir dans le calendrier'
  return (
    <Button
      type="button"
      variant="secondary"
      ghost
      iconOnly
      className={cn(
        !open && 'flat-fill text-primary rounded-full [--fill:var(--primary)]',
      )}
      aria-label={label}
      title={label}
      aria-expanded={open}
      onClick={onToggle}
    >
      {open ? <XIcon /> : <CalendarIcon />}
    </Button>
  )
}

interface DayStripProps {
  value: string
  onChange: (day: string) => void
  /** Today in Europe/Paris: the last day offered. */
  today: string
  invalid?: boolean
  /** The month opens or closes (the sheet makes room for it). */
  onPickingChange?: (picking: boolean) => void
}

/**
 * The day of a transaction (#398, the owner's « bande de jours »): one row
 * of whole days, the oldest on the left and today at the end like a
 * calendar, as many as fit (never a tile cut in half). ‹ and › above it, or
 * a swipe, turn the page; the calendar button reaches any day. The chosen
 * day is named above the strip.
 */
export function DayStrip({
  value,
  onChange,
  today,
  invalid,
  onPickingChange,
}: DayStripProps) {
  const strip = useRef<HTMLDivElement>(null)
  const [count, setCount] = useState(7)
  const [end, setEnd] = useState(() => pageEndFor(value || today, today, 7))
  const [slide, setSlide] = useState<'earlier' | 'later' | null>(null)
  const swipe = useRef<{ x: number; turned: boolean } | null>(null)
  // The month on screen (#398 feedback): any day, one tap.
  const [picking, setPickingState] = useState(false)
  /** The month shown once open: the chosen day's. */
  const [shownMonth, setShownMonth] = useState(() => monthOf(value || today))
  const setPicking = (open: boolean) => {
    if (open) setShownMonth(monthOf(value || today))
    setPickingState(open)
    onPickingChange?.(open)
  }

  useLayoutEffect(() => {
    const node = strip.current
    if (!node) return
    const measure = () => {
      // Not laid out (a hidden step, tests): keep the default.
      if (node.clientWidth > 0) setCount(daysThatFit(node.clientWidth))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  // The page holding the chosen day, whenever it or the width changes.
  useEffect(() => {
    setEnd(pageEndFor(value || today, today, count))
  }, [value, today, count])

  const days = Array.from({ length: count }, (_, index) =>
    addDays(end, index - count + 1),
  )
  const atToday = end >= today

  function turn(pages: number) {
    if (pages > 0 && atToday) return
    setSlide(pages < 0 ? 'earlier' : 'later')
    setEnd((current) => {
      const next = addDays(current, pages * count)
      return next > today ? today : next
    })
  }

  return (
    // The month open: its header and its days in one column, as wide as a
    // phone at most, centred (#398 feedback).
    // Closed, a white card (#1246, the owner's « Semaine claire »): the day
    // written whole, ‹ › and the calendar, then the week.
    <div
      className={cn(
        'space-y-1.5',
        !picking && 'card-surface rounded-card px-2 pt-2 pb-3',
        // Open: the whole height the step gives it, the weeks sharing it.
        picking && 'mx-auto flex h-full w-full max-w-[420px] flex-col',
      )}
    >
      <div className="flex min-h-[44px] items-center gap-1">
        {/* The month open: ‹ › then its name, ✕ at the end, the month
            under it, nothing else (the owner's requests). */}
        {picking ? (
          <MonthHead month={shownMonth} onMonth={setShownMonth} today={today} />
        ) : (
          <p
            className={cn(
              'min-w-0 flex-1 truncate px-1.5 text-[18px] font-semibold max-[359px]:px-1 max-[359px]:text-[16px]',
              invalid && 'text-destructive',
            )}
            aria-live="polite"
          >
            {value ? (
              <>
                <span className="max-[359px]:hidden">
                  {longDay(toDate(value), today)}
                </span>
                <span className="hidden max-[359px]:inline">
                  {shortDay(toDate(value))}
                </span>
              </>
            ) : (
              'Choisissez un jour'
            )}
          </p>
        )}
        {!picking && (
          <>
            <Button
              type="button"
              variant="secondary"
              ghost
              iconOnly
              aria-label="Jours précédents"
              title="Jours précédents"
              onClick={() => turn(-1)}
            >
              <ChevronLeftIcon />
            </Button>
            <Button
              type="button"
              variant="secondary"
              ghost
              iconOnly
              aria-label="Jours suivants"
              title="Jours suivants"
              disabled={atToday}
              onClick={() => turn(1)}
            >
              <ChevronRightIcon />
            </Button>
          </>
        )}
        <CalendarToggle open={picking} onToggle={() => setPicking(!picking)} />
      </div>
      {picking && (
        <MonthDays
          value={value}
          month={shownMonth}
          onMonth={setShownMonth}
          today={today}
          onPick={(day) => {
            onChange(day)
            setPicking(false)
          }}
        />
      )}
      <div
        ref={strip}
        hidden={picking}
        role="radiogroup"
        aria-label="Jour"
        aria-invalid={invalid || undefined}
        className="touch-pan-y overflow-hidden"
        onPointerDown={(event) => {
          swipe.current = { x: event.clientX, turned: false }
        }}
        onPointerUp={(event) => {
          const start = swipe.current
          if (!start) return
          const dx = event.clientX - start.x
          if (Math.abs(dx) < SWIPE_PX) return
          start.turned = true
          turn(dx > 0 ? -1 : 1)
        }}
        onClickCapture={(event) => {
          // A swipe that ends on a tile doesn't choose it.
          if (swipe.current?.turned) {
            event.preventDefault()
            event.stopPropagation()
          }
          swipe.current = null
        }}
      >
        <div
          key={end}
          style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
          className={cn(
            'grid',
            slide &&
              'animate-in fade-in duration-200 motion-reduce:animate-none',
            slide === 'earlier' && 'slide-in-from-left-6',
            slide === 'later' && 'slide-in-from-right-6',
          )}
        >
          {days.map((day) => (
            <WeekDay
              key={day}
              date={toDate(day)}
              label={spokenDay(day, today)}
              chosen={day === value}
              isToday={day === today}
              onPick={() => onChange(day)}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
