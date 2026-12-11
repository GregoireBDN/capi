import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CategoryIcon,
  ItemList,
  ItemListGroup,
  ItemListRow,
  cn,
} from '@capi/ui'
import {
  ArrowLeftRightIcon,
  BanknoteIcon,
  CalendarClockIcon,
  CheckIcon,
  HandCoinsIcon,
  HandHeartIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useState } from 'react'
import type {
  ContactOwedDto,
  PendingClaimDto,
  ReceivableDto,
} from '#/api/types.gen'
import { formatMonth } from '#/lib/calendar'
import { formatCents } from '#/lib/money'
import { OWE_TONE, OWED_TONE, shortCents } from './DebtArrows'
import { ledgerEntries, ledgerMonths, ledgerTotal } from './ledger'
import type { LedgerEntry } from './ledger'
import { isNewForMe } from './LinkedClaim'

/** Rows without chevron: the amounts keep the room on a phone. */
const ROW = 'rounded-2xl [&>svg:last-child]:hidden'

/** « 1 déc. »: the month heading above says the year. */
function shortDay(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)))
}

/** Months shown before « Plus ancien ». */
const RECENT_MONTHS = 3

/** « +12,50 € », « −56,00 € »: the sign always written. */
function signedCents(cents: number): string {
  return `${cents < 0 ? '−' : '+'}${shortCents(Math.abs(cents))}`
}

/**
 * « Les comptes » on a person's page (the owner's « D · Les comptes »,
 * 2026-12-11): every flow between them, signed, by month with each month's
 * sum, newest first; the sum of everything in the title is what is left to
 * settle (green they owe, orange he owes). Settled expenses stay, marked ✓
 * (repaid) or ⇆ (offset). This month's shared charges not booked yet are
 * pale and not counted. An expense opens its sheet, a claim they noted its
 * own.
 */
export function LedgerCard({
  data,
  onOpen,
  onOpenPending,
}: {
  data: ContactOwedDto
  onOpen: (item: ReceivableDto) => void
  onOpenPending: (claim: PendingClaimDto) => void
}) {
  const [all, setAll] = useState(false)
  const entries = ledgerEntries(data)
  if (entries.length === 0) return null
  const months = ledgerMonths(entries)
  const shown = all ? months : months.slice(0, RECENT_MONTHS)
  const total = ledgerTotal(entries)
  const name = data.contact.name
  return (
    <Card size="sm" data-slot="ledger">
      <CardHeader className="flex flex-row items-center gap-x-3">
        <CardTitle className="flex-1 whitespace-nowrap">Les comptes</CardTitle>
        <span
          className={cn(
            'font-semibold whitespace-nowrap tabular-nums',
            total > 0
              ? OWED_TONE
              : total < 0
                ? OWE_TONE
                : 'text-muted-foreground',
          )}
        >
          {total === 0 ? (
            <span className="inline-flex items-center gap-1">
              <CheckIcon aria-hidden className="size-4" />
              {formatCents(0)}
            </span>
          ) : (
            signedCents(total)
          )}
        </span>
      </CardHeader>
      <CardContent className="space-y-2">
        <ItemList>
          {shown.map((month) => (
            <ItemListGroup
              key={month.month}
              // No chevron spacer: the rows have none.
              className="[&>div>span:last-child]:hidden"
              title={formatMonth(month.month)}
              total={
                <span className="text-muted-foreground">
                  {signedCents(month.cents)}
                </span>
              }
            >
              {month.entries.map((entry) => (
                <EntryRow
                  key={entry.key}
                  entry={entry}
                  name={name}
                  onOpen={onOpen}
                  onOpenPending={onOpenPending}
                />
              ))}
            </ItemListGroup>
          ))}
        </ItemList>
        {!all && months.length > RECENT_MONTHS && (
          <Button
            type="button"
            variant="primary"
            ghost
            className="w-full"
            onClick={() => setAll(true)}
          >
            Plus ancien
          </Button>
        )}
      </CardContent>
    </Card>
  )
}

function Amount({ cents, pale }: { cents: number; pale?: boolean }) {
  return (
    <span
      className={cn(
        'font-semibold',
        pale ? 'text-muted-foreground' : cents < 0 ? OWE_TONE : OWED_TONE,
      )}
    >
      {signedCents(cents)}
    </span>
  )
}

function Glyph({
  children,
  className,
}: {
  children: ReactNode
  className: string
}) {
  return (
    <span
      className={cn(
        'flex size-full items-center justify-center rounded-full',
        className,
      )}
    >
      {children}
    </span>
  )
}

const MARKS = {
  paid: { icon: CheckIcon, label: 'Remboursé', tone: OWED_TONE },
  offset: { icon: ArrowLeftRightIcon, label: 'Compensé', tone: 'text-primary' },
  forgiven: { icon: HandHeartIcon, label: 'Abandonné', tone: '' },
} as const

function EntryRow({
  entry,
  name,
  onOpen,
  onOpenPending,
}: {
  entry: LedgerEntry
  name: string
  onOpen: (item: ReceivableDto) => void
  onOpenPending: (claim: PendingClaimDto) => void
}) {
  const day = shortDay(entry.on)
  switch (entry.kind) {
    case 'expense': {
      const { item, settled } = entry
      const mark = settled ? MARKS[settled] : null
      return (
        <ItemListRow
          asChild
          icon={
            item.category ? (
              <CategoryIcon
                icon={item.category.icon ?? undefined}
                color={item.category.color}
              />
            ) : undefined
          }
          iconClassName="bg-transparent"
          className={ROW}
          title={
            <>
              {item.label}
              {isNewForMe(item) && (
                <span className="bg-primary ml-2 inline-block size-2 rounded-full align-middle" />
              )}
            </>
          }
          subtitle={
            <span className="inline-flex items-center gap-1">
              {day}
              {mark && (
                <mark.icon
                  role="img"
                  aria-label={mark.label}
                  className={cn('size-3.5', mark.tone)}
                />
              )}
            </span>
          }
          value={<Amount cents={entry.cents} />}
        >
          <button
            type="button"
            className="w-full text-left"
            onClick={() => onOpen(item)}
          />
        </ItemListRow>
      )
    }
    case 'pending':
      return (
        <ItemListRow
          asChild
          icon={
            <CategoryIcon icon={null} color={null} fallback={HandCoinsIcon} />
          }
          iconClassName="bg-transparent"
          className={ROW}
          title={entry.claim.title}
          subtitle={`${day} · à relier`}
          value={<Amount cents={entry.cents} />}
        >
          <button
            type="button"
            className="w-full text-left"
            onClick={() => onOpenPending(entry.claim)}
          />
        </ItemListRow>
      )
    case 'transfer':
      return (
        <StillRow
          icon={
            <Glyph className="bg-primary/10 text-primary">
              <BanknoteIcon />
            </Glyph>
          }
          title="Virement"
          subtitle={
            entry.cents < 0 ? `${day} · de ${name}` : `${day} · à ${name}`
          }
          value={<Amount cents={entry.cents} />}
        />
      )
    case 'forgiven':
      return (
        <StillRow
          icon={
            <Glyph className="bg-muted text-muted-foreground">
              <HandHeartIcon />
            </Glyph>
          }
          title="Abandonné"
          subtitle={day}
          value={<Amount cents={entry.cents} />}
        />
      )
    case 'expected':
      return (
        <StillRow
          className="bg-emerald-500/10 hover:bg-emerald-500/10"
          icon={
            <Glyph className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
              <CalendarClockIcon />
            </Glyph>
          }
          title={entry.expected.name}
          subtitle={`Prévu ${day}`}
          value={<Amount cents={entry.cents} pale />}
        />
      )
  }
}

/** A row that opens nothing. */
function StillRow({
  className,
  ...props
}: {
  icon: ReactNode
  title: ReactNode
  subtitle: ReactNode
  value: ReactNode
  className?: string
}) {
  return (
    <ItemListRow
      asChild
      {...props}
      iconClassName="bg-transparent"
      className={cn(ROW, className ?? 'hover:bg-transparent')}
    >
      <div />
    </ItemListRow>
  )
}
