import { CategoryIcon, cn } from '@capi/ui'
import {
  CalendarDaysIcon,
  CheckIcon,
  ChevronDownIcon,
  ClockIcon,
  HistoryIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { shortCents } from './DebtArrows'
import { beforeTitle, monthWord, shortDay } from './format'
import { refundParts } from './RefundMonth'
import type { RecapLine, TransferRecap } from './transfer-recap'

/** « +20 € », « −9,50 € »: whole euros without « ,00 » (#1213). */
const signed = (cents: number) =>
  `${cents < 0 ? '−' : '+'}${shortCents(Math.abs(cents))}`

/** The left column: a chevron or a tick, always the same width. */
const LEAD = 'grid w-[28px] shrink-0 place-items-center'

interface Group {
  key: string
  title: string
  lines: RecapLine[]
  sign: 1 | -1
}

/** What happened since the start, in the order it is read. */
function groupsOf(recap: TransferRecap, name: string): Group[] {
  const groups: Group[] = [
    { key: 'theirs', title: `Payé pour ${name}`, lines: recap.theirs, sign: 1 },
    { key: 'mine', title: `Payé par ${name}`, lines: recap.mine, sign: -1 },
    {
      key: 'their-payments',
      title: 'Déjà remboursé',
      lines: recap.theirPayments,
      sign: -1,
    },
    {
      key: 'my-payments',
      title: `Déjà remboursé à ${name}`,
      lines: recap.myPayments,
      sign: 1,
    },
  ]
  return groups.filter((group) => group.lines.length > 0)
}

/**
 * The refund as a thread (#1213, the owner's « Le fil », 2026-12-19): one
 * step per period, before the month, the month, the charges to come, each
 * a title on the page with its sum, no sentence (the owner: the thread
 * already says it), joined by a thin thread. Each step folds (« trop
 * d'informations »); « À venir » lists the charges, each ticked to be
 * settled ahead or not.
 */
export function TransferLines({
  recap,
  name,
  month,
  ticks,
  onToggle,
}: {
  recap: TransferRecap
  name: string
  /** `YYYY-MM`: the current month, where the steps split. */
  month: string
  ticks: ReadonlySet<string>
  onToggle: (key: string) => void
}) {
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set())
  const toggle = (key: string) =>
    setOpened((before) => {
      const next = new Set(before)
      if (!next.delete(key)) next.add(key)
      return next
    })
  const parts = refundParts(recap)
  const groups = groupsOf(recap, name)
  const start = recap.from ?? `${month}-01`
  return (
    <ol className="pt-2">
      {recap.before.length > 0 && (
        <Step
          title={beforeTitle(start)}
          icon={<HistoryIcon />}
          cents={parts.before}
          open={opened.has('before')}
          onToggle={() => toggle('before')}
        >
          {recap.before.map((line) => (
            <Line key={line.key} line={line} cents={line.sign * line.cents} />
          ))}
        </Step>
      )}
      {groups.length > 0 && (
        <Step
          title={`En ${monthWord(month)}`}
          icon={<CalendarDaysIcon />}
          cents={parts.month}
          open={opened.has('month')}
          onToggle={() => toggle('month')}
        >
          {groups.map((group) => (
            <section key={group.key} aria-label={group.title}>
              <h4 className="text-muted-foreground pt-2 text-xs font-semibold">
                {group.title}
              </h4>
              {group.lines.map((line) => (
                <Line
                  key={line.key}
                  line={line}
                  cents={group.sign * line.cents}
                />
              ))}
            </section>
          ))}
        </Step>
      )}
      {recap.coming.length > 0 && (
        <Step
          title={parts.dueOn ? `Le ${shortDay(parts.dueOn)}` : 'À venir'}
          icon={<ClockIcon />}
          ahead
          cents={recap.tickedCents}
          open={opened.has('coming')}
          onToggle={() => toggle('coming')}
        >
          <ul aria-label="Régler d’avance">
            {recap.coming.map((line) => (
              <li key={line.key}>
                <ComingLine
                  line={line}
                  on={ticks.has(line.key)}
                  onToggle={() => onToggle(line.key)}
                />
              </li>
            ))}
          </ul>
        </Step>
      )}
    </ol>
  )
}

/**
 * Solid colour, light text (the owner, 2026-12-19: the pale tints « ressortent
 * mal »), as the talk bar of the person's page.
 */
const SOLID_OWED =
  'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-emerald-950'
const SOLID_OWE =
  'bg-orange-600 text-white dark:bg-orange-500 dark:text-orange-950'

/**
 * A step of the thread: a tinted tile with its icon (green when the step
 * is owed to the owner, orange when he owes it; a day to come dashed), a
 * thin thread down to the next one; the title and the sum as a pill on one
 * line, the chevron at the end, the lines once opened.
 */
function Step({
  title,
  icon,
  ahead = false,
  cents,
  open,
  onToggle,
  children,
}: {
  title: string
  icon: ReactNode
  ahead?: boolean
  cents: number
  open: boolean
  onToggle: () => void
  children: ReactNode
}) {
  const owe = cents < 0
  return (
    <li aria-label={title} className="group flex gap-3">
      <span aria-hidden className="flex w-9 shrink-0 flex-col items-center">
        <span
          className={cn(
            'mt-1 grid size-9 shrink-0 place-items-center rounded-xl [&_svg]:size-[18px] [&_svg]:stroke-[2.4]',
            ahead
              ? owe
                ? 'border-2 border-dashed border-orange-600 text-orange-700 dark:border-orange-400 dark:text-orange-400'
                : 'border-2 border-dashed border-emerald-600 text-emerald-700 dark:border-emerald-400 dark:text-emerald-400'
              : owe
                ? SOLID_OWE
                : SOLID_OWED,
          )}
        >
          {icon}
        </span>
        <span className="bg-foreground/10 my-1.5 w-0.5 flex-1 rounded-full group-last:hidden" />
      </span>
      <div className="min-w-0 flex-1 pb-4">
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className="flex min-h-11 w-full items-center gap-2 pt-0.5 text-left"
        >
          <span className="min-w-0 flex-1 text-[0.8rem] leading-tight font-semibold">
            {title}
          </span>
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-[0.7rem] font-semibold whitespace-nowrap tabular-nums',
              owe ? SOLID_OWE : SOLID_OWED,
            )}
          >
            {signed(cents)}
          </span>
          <ChevronDownIcon
            aria-hidden
            className={cn(
              'text-muted-foreground size-4 shrink-0 transition-transform',
              open && 'rotate-180',
            )}
          />
        </button>
        {open && <div className="pb-1">{children}</div>}
      </div>
    </li>
  )
}

function ComingLine({
  line,
  on,
  onToggle,
}: {
  line: RecapLine
  on: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      onClick={onToggle}
      className="flex min-h-12 w-full items-center gap-2 text-left"
    >
      <span aria-hidden className={LEAD}>
        <span
          className={cn(
            'grid size-[22px] place-items-center rounded-full',
            on ? 'bg-primary text-primary-foreground' : 'track-surface',
          )}
        >
          {on && <CheckIcon className="size-3.5" />}
        </span>
      </span>
      <LineBody line={line} cents={line.cents} dim={!on} />
    </button>
  )
}

function Line({ line, cents }: { line: RecapLine; cents: number }) {
  return (
    <div className="flex min-h-12 items-center gap-2">
      <LineBody line={line} cents={cents} />
    </div>
  )
}

function LineBody({
  line,
  cents,
  dim = false,
}: {
  line: RecapLine
  cents: number
  dim?: boolean
}) {
  return (
    <>
      <span className={cn('shrink-0', dim && 'opacity-45')}>
        <CategoryIcon icon={line.icon} color={line.color} />
      </span>
      <span className={cn('min-w-0 flex-1 leading-tight', dim && 'opacity-45')}>
        <span className="block truncate text-sm">{line.name}</span>
        <span className="text-muted-foreground block text-xs">
          {shortDay(line.date)}
        </span>
      </span>
      <span
        className={cn(
          'text-sm whitespace-nowrap tabular-nums',
          dim
            ? 'text-muted-foreground line-through opacity-60'
            : 'text-foreground',
        )}
      >
        {signed(cents)}
      </span>
      <span aria-hidden className="w-4 shrink-0" />
    </>
  )
}
