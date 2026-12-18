import { IconDisc, ItemRow } from '@capi/ui'
import { queryOptions, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ChevronRightIcon, HistoryIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { assistantJournalControllerList } from '#/api'
import { unwrap } from '#/lib/queries'
import { JournalTransactions } from './JournalTransactions'
import { StepDialog } from './StepDialog'
import type { JournalEntry } from './journal'
import {
  JOURNAL_SUBJECTS,
  journalAuthor,
  journalDayLabel,
  journalDays,
  journalTarget,
  journalTime,
  journalTitle,
} from './journal'
import { DAY_MS } from '#/lib/durations'

const assistantJournalQuery = queryOptions({
  queryKey: ['assistant-journal'] as const,
  queryFn: () =>
    unwrap(
      assistantJournalControllerList({
        query: { limit: 100 },
        throwOnError: false,
      }),
    ),
  staleTime: 0,
})

/** An entry's icon on its colour's tint. */
function SubjectTile({ entry }: { entry: JournalEntry }) {
  const { icon: Icon, colour } = JOURNAL_SUBJECTS[entry.subject]
  return (
    <span
      aria-hidden
      className="grid size-[36px] shrink-0 place-items-center rounded-[10px] [&_svg]:size-[20px]"
      style={{
        color: colour,
        background: `color-mix(in oklab, ${colour} 14%, var(--card))`,
      }}
    >
      <Icon />
    </span>
  )
}

const ROW =
  'hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-ring/50 flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-inset'

/** The row's tap: the rows it touched in a sheet, or their page. */
function Tap({
  entry,
  onOpen,
  className,
  children,
}: {
  entry: JournalEntry
  onOpen: (entry: JournalEntry) => void
  className: string
  children: ReactNode
}) {
  const target = journalTarget(entry)
  if (target?.kind === 'page') {
    return (
      <Link to={target.to} search={target.search} className={className}>
        {children}
      </Link>
    )
  }
  if (target?.kind === 'transactions') {
    return (
      <button type="button" onClick={() => onOpen(entry)} className={className}>
        {children}
      </button>
    )
  }
  return <div className={className}>{children}</div>
}

/** « 12 opérations classées », « 08:12 · Claude » under it. */
function EntryRow({
  entry,
  onOpen,
}: {
  entry: JournalEntry
  onOpen: (entry: JournalEntry) => void
}) {
  const target = journalTarget(entry)
  return (
    <li>
      <Tap entry={entry} onOpen={onOpen} className={ROW}>
        <SubjectTile entry={entry} />
        <span className="block min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold">
            {journalTitle(entry)}
          </span>
          <span className="text-muted-foreground block truncate text-[13px]">
            {journalTime(entry.createdAt)} · {journalAuthor(entry)}
          </span>
        </span>
        {target ? (
          <ChevronRightIcon
            aria-hidden
            className="text-muted-foreground size-4 shrink-0"
          />
        ) : null}
      </Tap>
    </li>
  )
}

/** The entries grouped by day, inside the panel. */
function Days({
  entries,
  onOpen,
  now,
}: {
  entries: readonly JournalEntry[]
  onOpen: (entry: JournalEntry) => void
  now: Date
}) {
  const days = useMemo(() => journalDays(entries), [entries])
  return (
    <div className="space-y-2">
      {days.map((day) => (
        <section key={day.day} aria-label={journalDayLabel(day.day, now)}>
          <h3 className="text-muted-foreground mb-1.5 px-3 text-[13px] font-medium">
            {journalDayLabel(day.day, now)}
          </h3>
          <ul>
            {day.entries.map((entry) => (
              <EntryRow key={entry.id} entry={entry} onOpen={onOpen} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

/** « 5 actions cette semaine », « Rien cette semaine ». */
function weekLine(entries: readonly JournalEntry[], now: Date): string {
  const week = entries.filter(
    (entry) => now.getTime() - Date.parse(entry.createdAt) < 7 * DAY_MS,
  ).length
  if (week === 0) return 'Rien cette semaine'
  return `${week} ${week > 1 ? 'actions' : 'action'} cette semaine`
}

/**
 * « Journal » (#1058), a row of the page's « En détail » card: how many
 * actions this week; a tap opens the days, newest first, in a sheet, and a
 * row there the rows it touched (the transactions in a sheet, else their
 * page). Nothing shows while no assistant ever wrote.
 */
export function AssistantJournal() {
  const journal = useQuery(assistantJournalQuery)
  const [open, setOpen] = useState(false)
  const [opened, setOpened] = useState<JournalEntry | null>(null)
  const now = useMemo(() => new Date(), [journal.data])
  const entries = journal.data ?? []
  if (entries.length === 0) return null
  return (
    <>
      <ItemRow
        leading={
          <IconDisc color="var(--chart-7)" tone="tint" shape="tile" size="lg">
            <HistoryIcon />
          </IconDisc>
        }
        title="Journal"
        subtitle={weekLine(entries, now)}
        onClick={() => setOpen(true)}
      />
      <StepDialog
        open={open}
        onOpenChange={setOpen}
        label="Journal des assistants"
        description={weekLine(entries, now)}
        title="Journal"
      >
        <div className="-mx-3">
          <Days entries={entries} onOpen={setOpened} now={now} />
        </div>
      </StepDialog>
      <JournalTransactions entry={opened} onClose={() => setOpened(null)} />
    </>
  )
}
