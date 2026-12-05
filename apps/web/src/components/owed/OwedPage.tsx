import {
  Button,
  Card,
  CardContent,
  EmptyState,
  SegmentedControl,
  SegmentedControlItem,
  Skeleton,
  cn,
} from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  ArrowLeftRightIcon,
  CalendarClockIcon,
  CheckIcon,
  HandCoinsIcon,
  HourglassIcon,
  ReceiptTextIcon,
} from 'lucide-react'
import { useState } from 'react'
import type {
  ExpectedRepaymentDto,
  OffsetProposalDto,
  OwedContactRowDto,
  OwedListDto,
} from '#/api/types.gen'
import { PageHeader } from '#/components/app-shell/PageHeader'
import { DashboardCardHeader } from '#/components/dashboard/DashboardCardHeader'
import { formatMonth } from '#/lib/calendar'
import { formatCents } from '#/lib/money'
import { ROUTES } from '#/lib/routes'
import { ROW_BUTTON, ROW_LIST } from '#/lib/row-list'
import { ContactAvatar } from './ContactAvatar'
import { netText, OLD_AFTER_DAYS } from './format'
import type { OwedSide } from './format'
import { LinkRequestCard } from './LinkSheets'
import { OffsetOfferCard } from './OffsetOffer'
import { PaidForMeSheet } from './PaidForMeSheet'
import { owedErrorMessage, owedSummaryQuery } from './queries'

/**
 * « Dépenses partagées » (#359): what people owe the owner and what he owes
 * them, two lists (owner's « B. Deux listes »). Each list (the owner's
 * « A · Une ligne par personne », 2026-12-05): one total, green for what is
 * owed to him and orange for what he owes, then one row per person with
 * this month's shared charges still to come merged into it, the people all
 * settled below. Above them, « Compenser avec Camille ? » for each person
 * owed both ways (#484). Outside the net worth.
 */
export function OwedPage({
  side,
  onSideChange,
}: {
  side: OwedSide
  onSideChange: (side: OwedSide) => void
}) {
  const summary = useQuery(owedSummaryQuery)
  const [adding, setAdding] = useState(false)
  // Offers left for later, until the figures change.
  const [ignored, setIgnored] = useState<string[]>([])
  const offers = (summary.data?.offers ?? []).filter(
    (offer) => !ignored.includes(offerKey(offer)),
  )
  const list: OwedListDto | undefined =
    side === 'owed' ? summary.data?.owedToMe : summary.data?.iOwe

  return (
    <div className="@container space-y-6">
      <PageHeader
        title="Dépenses partagées"
        description="Ce qu’on vous doit et ce que vous devez, hors patrimoine."
        actions={[
          {
            label: 'Quelqu’un a payé pour moi',
            icon: <ReceiptTextIcon />,
            onSelect: () => setAdding(true),
            primary: true,
          },
        ]}
      />
      <SegmentedControl
        fullWidth
        aria-label="Sens"
        value={side}
        onValueChange={onSideChange}
      >
        <SegmentedControlItem value="owed">On me doit</SegmentedControlItem>
        <SegmentedControlItem value="owe">Je dois</SegmentedControlItem>
      </SegmentedControl>

      {(summary.data?.linkRequests ?? []).map((request) => (
        <LinkRequestCard key={request.id} request={request} />
      ))}

      {offers.length > 0 && (
        <div className="space-y-2">
          {offers.map((offer) => (
            <OffsetOfferCard
              key={offer.contactId}
              offer={offer}
              onIgnore={() => setIgnored((keys) => [...keys, offerKey(offer)])}
            />
          ))}
        </div>
      )}

      {summary.isPending ? (
        <Skeleton className="h-48 w-full rounded-xl" />
      ) : summary.isError ? (
        <p className="text-destructive text-sm">
          {owedErrorMessage(summary.error)}
        </p>
      ) : list ? (
        <SideList
          side={side}
          list={list}
          expected={side === 'owed' ? summary.data.expected : []}
          onAdd={() => setAdding(true)}
        />
      ) : null}

      <PaidForMeSheet open={adding} onOpenChange={setAdding} />
    </div>
  )
}

/** An offer is left for later until its figures change. */
function offerKey(offer: OffsetProposalDto): string {
  return `${offer.contactId}:${offer.owedToMeCents}:${offer.iOweCents}`
}

/**
 * One person of a side (#359, the owner's « A · Une ligne par personne »,
 * 2026-12-05): what they owe now, plus what is still to come this month
 * from the recurring items shared with them and not booked yet (a booked
 * charge is already a receivable, so in `owedCents`).
 */
interface PersonLine {
  row: OwedContactRowDto
  /** Shared charges of the month not booked yet. */
  toComeCents: number
  /** The day the next of them is expected. */
  toComeDate: string | null
}

function personLines(
  list: OwedListDto,
  expected: ExpectedRepaymentDto[],
): { open: PersonLine[]; settled: PersonLine[] } {
  const toCome = new Map<
    string,
    { cents: number; date: string; name: string }
  >()
  for (const item of expected) {
    if (item.receivableId !== null) continue
    const cents = Math.max(0, item.expectedCents - item.receivedCents)
    if (cents === 0) continue
    const seen = toCome.get(item.contactId)
    toCome.set(item.contactId, {
      cents: (seen?.cents ?? 0) + cents,
      date: seen && seen.date < item.date ? seen.date : item.date,
      name: item.contactName,
    })
  }
  const line = (row: OwedContactRowDto): PersonLine => {
    const extra = toCome.get(row.contactId)
    toCome.delete(row.contactId)
    return {
      row,
      toComeCents: extra?.cents ?? 0,
      toComeDate: extra?.date ?? null,
    }
  }
  const open = list.contacts.map(line)
  const settled: PersonLine[] = []
  for (const row of list.settled) {
    const person = line(row)
    ;(person.toComeCents > 0 ? open : settled).push(person)
  }
  // Someone with only charges to come, in neither list yet.
  for (const [contactId, extra] of toCome) {
    open.push({
      row: {
        contactId,
        name: extra.name,
        owedCents: 0,
        openCount: 0,
        oldestOpenDate: null,
        oldestOpenDays: null,
        netCents: 0,
        linked: false,
        newCount: 0,
      },
      toComeCents: extra.cents,
      toComeDate: extra.date,
    })
  }
  open.sort(
    (a, b) =>
      b.row.owedCents + b.toComeCents - (a.row.owedCents + a.toComeCents),
  )
  return { open, settled }
}

/** Green what is owed to me, orange what I owe (the owner's rule). */
const TONE = {
  owed: { text: 'text-chart-income', bar: 'bg-chart-income' },
  owe: { text: 'text-chart-expense', bar: 'bg-chart-expense' },
} as const

function SideList({
  side,
  list,
  expected,
  onAdd,
}: {
  side: OwedSide
  list: OwedListDto
  expected: ExpectedRepaymentDto[]
  onAdd: () => void
}) {
  const { open, settled } = personLines(list, expected)
  if (open.length + settled.length === 0) {
    return (
      <EmptyState
        icon={<CheckIcon />}
        title={
          side === 'owed'
            ? 'Personne ne vous doit rien'
            : 'Vous ne devez rien à personne'
        }
        actions={
          side === 'owe' ? (
            <Button iconStart={<ReceiptTextIcon />} onClick={onAdd}>
              Quelqu’un a payé pour moi
            </Button>
          ) : undefined
        }
      />
    )
  }
  const total = open.reduce(
    (sum, person) => sum + person.row.owedCents + person.toComeCents,
    0,
  )
  const max = Math.max(
    1,
    ...open.map((person) => person.row.owedCents + person.toComeCents),
  )
  const tone = TONE[side]
  return (
    <>
      <div className="glass-card rounded-card flex items-center gap-3 p-4">
        <span
          aria-hidden="true"
          className={cn(
            // Left out below 340px: the total keeps the room.
            'hidden size-11 shrink-0 items-center justify-center rounded-full @[340px]:flex [&_svg]:size-6',
            tone.text,
            side === 'owed' ? 'bg-chart-income/15' : 'bg-chart-expense/15',
          )}
        >
          <HandCoinsIcon />
        </span>
        <span className="min-w-0">
          <span className="text-muted-foreground block text-sm">
            {side === 'owed' ? 'On me doit' : 'Je dois'}
          </span>
          <span
            className={cn(
              'block text-2xl font-semibold whitespace-nowrap tabular-nums @[340px]:text-3xl',
              total > 0 && tone.text,
            )}
          >
            {formatCents(total)}
          </span>
        </span>
      </div>
      {open.length > 0 && (
        <ul className={ROW_LIST} aria-label="Par personne">
          {open.map((person) => (
            <PersonRow
              key={person.row.contactId}
              person={person}
              side={side}
              max={max}
            />
          ))}
        </ul>
      )}
      {settled.length > 0 && (
        <ul className={ROW_LIST} aria-label="Tout réglé">
          {settled.map((person) => (
            <PersonRow
              key={person.row.contactId}
              person={person}
              side={side}
              max={max}
            />
          ))}
        </ul>
      )}
    </>
  )
}

/** « 31 déc. » */
function shortDay(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)))
}

/**
 * A person's row (#545 rule): avatar, name, amount, a bar (owed now
 * solid, still to come this month pale), and one short line of icons:
 * open items, the oldest one's age (bold past 30 days), when the shared
 * charges are expected, owed both ways. The words are on their page.
 */
function PersonRow({
  person,
  side,
  max,
}: {
  person: PersonLine
  side: OwedSide
  max: number
}) {
  const { row, toComeCents, toComeDate } = person
  const tone = TONE[side]
  const amount = row.owedCents + toComeCents
  const settled = amount === 0
  const old = (row.oldestOpenDays ?? 0) > OLD_AFTER_DAYS
  const both = !settled && Math.abs(row.netCents) !== row.owedCents
  return (
    <li>
      <Link
        to={ROUTES.owedContact}
        params={{ contactId: row.contactId }}
        search={side === 'owe' ? { side } : {}}
        data-settled={settled}
        className={cn(
          ROW_BUTTON,
          'flex min-w-0 items-center gap-3 px-3 py-2 data-[settled=true]:opacity-60',
        )}
      >
        <ContactAvatar name={row.name} linked={row.linked} />
        <span className="min-w-0 flex-1 space-y-1">
          <span className="flex items-baseline gap-x-2">
            <span className="flex min-w-0 flex-1 items-center gap-2">
              <span className="truncate font-medium">{row.name}</span>
              {row.newCount > 0 && (
                // A dot, not a word: the amount keeps its room at 320px.
                <span className="bg-primary size-2 shrink-0 rounded-full">
                  <span className="sr-only">
                    {row.newCount > 1 ? `${row.newCount} nouveaux` : 'Nouveau'}
                  </span>
                </span>
              )}
            </span>
            <span
              className={cn(
                'shrink-0 font-semibold whitespace-nowrap tabular-nums',
                settled ? 'text-muted-foreground' : tone.text,
              )}
            >
              {formatCents(amount)}
            </span>
          </span>
          {!settled && (
            <span
              aria-hidden="true"
              className="bg-muted flex h-1.5 overflow-hidden rounded-full"
            >
              <span
                className={cn('block h-full min-w-1.5 rounded-full', tone.bar)}
                style={{ width: `${(row.owedCents / max) * 100}%` }}
                hidden={row.owedCents === 0}
              />
              <span
                className={cn(
                  'block h-full rounded-full',
                  side === 'owed'
                    ? 'bg-chart-income/35'
                    : 'bg-chart-expense/35',
                )}
                style={{ width: `${(toComeCents / max) * 100}%` }}
                hidden={toComeCents === 0}
              />
            </span>
          )}
          <span className="text-muted-foreground flex items-center gap-2 text-xs [&_svg]:size-3.5 [&_svg]:shrink-0">
            {settled ? (
              <span className="flex items-center gap-1">
                <CheckIcon aria-hidden="true" />
                Tout réglé
              </span>
            ) : (
              <>
                {row.openCount > 0 && (
                  <span className="flex items-center gap-1">
                    <ReceiptTextIcon aria-hidden="true" />
                    <span className="sr-only">Dépenses ouvertes : </span>
                    {row.openCount}
                  </span>
                )}
                {row.oldestOpenDays !== null && row.openCount > 0 && (
                  <span
                    className={cn(
                      'flex items-center gap-1',
                      old && 'text-foreground font-medium',
                    )}
                  >
                    <HourglassIcon aria-hidden="true" />
                    <span className="sr-only">depuis </span>
                    {row.oldestOpenDays} j
                  </span>
                )}
                {toComeDate && (
                  <span className="flex items-center gap-1">
                    <CalendarClockIcon aria-hidden="true" />
                    <span className="sr-only">
                      {`${formatCents(toComeCents)} prévus le `}
                    </span>
                    {shortDay(toComeDate)}
                  </span>
                )}
                {both && (
                  <span className="flex items-center">
                    <ArrowLeftRightIcon aria-hidden="true" />
                    <span className="sr-only">
                      {`net : ${netText(row.name, row.netCents)}`}
                    </span>
                  </span>
                )}
              </>
            )}
          </span>
        </span>
      </Link>
    </li>
  )
}

/**
 * This month's repayments expected from shared recurring items, on a
 * person's page: one row per charge (name, amount, a bar of what came
 * back, its day), no sentence (owner, 2026-12-05).
 */
export function ExpectedCard({
  month,
  expected,
}: {
  month: string
  expected: ExpectedRepaymentDto[]
}) {
  return (
    <Card size="sm">
      <DashboardCardHeader
        title={`Prévu en ${formatMonth(month).split(' ')[0].toLowerCase()}`}
      />
      <CardContent>
        <ul className="space-y-3">
          {expected.map((item) => {
            const done = item.receivedCents >= item.expectedCents
            return (
              <li
                key={`${item.recurringItemId}:${item.receivableId ?? ''}`}
                className="space-y-1"
              >
                <span className="flex items-baseline gap-2">
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {item.name}
                  </span>
                  <span className="text-chart-income shrink-0 font-semibold whitespace-nowrap tabular-nums">
                    {formatCents(item.expectedCents)}
                  </span>
                </span>
                <span
                  className="bg-chart-income/25 block h-1.5 overflow-hidden rounded-full"
                  role="img"
                  aria-label={`${formatCents(item.receivedCents)} reçus sur ${formatCents(item.expectedCents)}`}
                >
                  <span
                    className="bg-chart-income block h-full rounded-full"
                    style={{
                      width: `${item.expectedCents > 0 ? Math.min(100, (item.receivedCents / item.expectedCents) * 100) : 0}%`,
                    }}
                  />
                </span>
                <span className="text-muted-foreground flex items-center gap-1 text-xs [&_svg]:size-3.5">
                  {done ? (
                    <>
                      <CheckIcon aria-hidden="true" /> Reçu
                    </>
                  ) : (
                    <>
                      <CalendarClockIcon aria-hidden="true" />
                      {shortDay(item.date)}
                    </>
                  )}
                </span>
              </li>
            )
          })}
        </ul>
      </CardContent>
    </Card>
  )
}
