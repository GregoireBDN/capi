import { CategoryIcon, IconDisc, cn } from '@capi/ui'
import { CalendarDaysIcon, ChevronRightIcon } from 'lucide-react'
import type { ReceivableDto } from '#/api/types.gen'
import { formatMonth, monthOf } from '#/lib/calendar'
import { shortCents } from './DebtArrows'
import { shortDay } from './format'

const longDay = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
})

/** `2026-12-02` → « 2 décembre ». */
function dayAndMonth(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  return longDay.format(new Date(Date.UTC(year, month - 1, day)))
}

/** The expense the refund starts at: the first one of that day. */
function firstOn(
  choices: readonly ReceivableDto[],
  from: string,
): ReceivableDto | undefined {
  return choices.filter((item) => item.bookingDate === from).at(-1)
}

/**
 * « Compter à partir du 2 décembre · Courses » (#1213, the owner's « B2 · La
 * phrase »): where the refund starts, a tap picks another expense.
 */
export function StartRow({
  from,
  choices,
  onPick,
}: {
  from: string
  choices: readonly ReceivableDto[]
  onPick: () => void
}) {
  const first = firstOn(choices, from)
  return (
    <button
      type="button"
      onClick={onPick}
      className="card-surface flex min-h-16 w-full items-center gap-3 rounded-[1.1rem] px-3 py-2 text-left"
    >
      <IconDisc color="var(--primary)" tone="tint" shape="tile" size="lg">
        <CalendarDaysIcon />
      </IconDisc>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="text-muted-foreground block truncate text-xs">
          Compter à partir du
        </span>
        <span className="block truncate text-sm">
          <span className="font-semibold">{dayAndMonth(from)}</span>
          {first && (
            <span className="text-muted-foreground"> · {first.label}</span>
          )}
        </span>
      </span>
      <ChevronRightIcon
        aria-hidden
        className="text-muted-foreground size-4 shrink-0"
      />
    </button>
  )
}

/**
 * « À partir de quand ? »: every shared expense, newest first, one block a
 * month; a tap starts the refund there. Older ones fade, the start is
 * ringed.
 */
export function StartPicker({
  from,
  choices,
  onChoose,
}: {
  from: string | null
  choices: readonly ReceivableDto[]
  onChoose: (date: string) => void
}) {
  const months = new Map<string, ReceivableDto[]>()
  for (const item of choices) {
    const month = monthOf(item.bookingDate)
    months.set(month, [...(months.get(month) ?? []), item])
  }
  const start = from === null ? undefined : firstOn(choices, from)
  return (
    <div className="space-y-4">
      <p className="text-muted-foreground text-sm">
        Touchez la première dépense à compter.
      </p>
      {[...months].map(([month, items]) => (
        <section key={month} aria-label={formatMonth(month)}>
          <h3 className="text-muted-foreground mb-2 px-2 text-sm font-semibold">
            {formatMonth(month)}
          </h3>
          <ul className="card-surface rounded-[1.1rem] px-2 py-1">
            {items.map((item) => (
              <li key={item.id}>
                <StartChoice
                  item={item}
                  chosen={item === start}
                  before={from !== null && item.bookingDate < from}
                  onChoose={() => onChoose(item.bookingDate)}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

function StartChoice({
  item,
  chosen,
  before,
  onChoose,
}: {
  item: ReceivableDto
  chosen: boolean
  before: boolean
  onChoose: () => void
}) {
  const sign = item.direction === 'owed_to_me' ? '+' : '−'
  return (
    <button
      type="button"
      aria-pressed={chosen}
      onClick={onChoose}
      // The start in view when the list opens, even months back.
      ref={
        chosen ? (node) => node?.scrollIntoView({ block: 'center' }) : undefined
      }
      className={cn(
        'flex min-h-14 w-full items-center gap-3 rounded-xl px-1 text-left',
        chosen && 'ring-primary ring-2',
        before && 'opacity-45',
      )}
    >
      <CategoryIcon
        icon={item.category?.icon ?? null}
        color={item.category?.color ?? null}
      />
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate text-sm">{item.label}</span>
        <span className="text-muted-foreground block text-xs">
          {shortDay(item.bookingDate)}
        </span>
      </span>
      {chosen ? (
        <span className="bg-primary text-primary-foreground rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap">
          À partir d’ici
        </span>
      ) : (
        <span className="text-sm whitespace-nowrap tabular-nums">
          {sign}
          {shortCents(item.amountCents)}
        </span>
      )}
    </button>
  )
}
