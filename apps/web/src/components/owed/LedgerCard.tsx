import { amountText } from '@capi/shared/amount-text'
import {
  Amount as AmountText,
  CategoryIcon,
  ItemListRow,
  PeriodBar,
  cn,
} from '@capi/ui'
import {
  BanknoteIcon,
  CalendarClockIcon,
  CheckIcon,
  FuelIcon,
  HandCoinsIcon,
  HandHeartIcon,
} from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import type {
  ContactOwedDto,
  ExpectedRepaymentDto,
  FuelMonthDto,
  PendingClaimDto,
  ReceivableDto,
} from '#/api/types.gen'
import { currentMonth, formatMonth } from '@capi/shared/calendar'
import { formatCents } from '@capi/shared/money'
import { OWE_TONE, OWED_TONE, shortCents } from './DebtArrows'
import {
  ledgerEntries,
  ledgerSteps,
  sinceEven,
  stepName,
} from '@capi/shared/owed-ledger'
import type { LedgerEntry as Entry, LedgerStep } from '@capi/shared/owed-ledger'
import { shortDay } from './format'
import { isNewForMe } from '@capi/shared/owed-item'
import { SectionTitle } from '#/components/shared'
import { LIST_BLOCK } from './PageSection'

/** A flow of « Les comptes », with the API's own rows. */
type LedgerEntry = Entry<ReceivableDto, PendingClaimDto, ExpectedRepaymentDto>

/** Rows without chevron: the amounts keep the room on a phone. */
const ROW = 'min-h-[60px] rounded-2xl py-[5px] [&>svg:last-child]:hidden'

/** Small discs, as the app's `TurnLine`, so the title fits beside them on a
 * phone; the finger still gets 44px (`touch-hitbox`). */
const MONTH_KEYS =
  'w-auto shrink-0 max-md:[&>button]:size-[1.4rem] max-md:[&_svg]:size-[0.9rem]'

/** « +12,50 € », « −56 € »: the sign always written. */
function signedCents(cents: number): string {
  return amountText(cents, { whole: 'auto' })
}

/**
 * « Les comptes » on a person's page (the owner's « D · Les comptes »,
 * 2026-12-11; on the page in E, #1179: the title and what is left on the
 * page, one white block per month like Opérations' days): every flow between them since they were last even (his ask:
 * once all is repaid the list starts again), signed, one month at a time
 * (`LedgerMonths`), newest first. Settled expenses stay, marked ✓
 * (repaid). This month's shared charges not booked yet are
 * pale and not counted. An expense opens its sheet, a claim they noted its
 * own.
 */
export function LedgerCard({
  data,
  fuelMonths = [],
  onOpen,
  onOpenPending,
  onOpenFuel,
}: {
  data: ContactOwedDto
  /** Fuel shared with them (#963): one « Essence » row a month. */
  fuelMonths?: readonly FuelMonthDto[]
  onOpen: (item: ReceivableDto) => void
  onOpenPending: (claim: PendingClaimDto) => void
  onOpenFuel?: (month: string) => void
}) {
  const entries = sinceEven(ledgerEntries(data, fuelMonths))
  if (entries.length === 0) return null
  return (
    <LedgerMonths
      steps={ledgerSteps(entries)}
      row={(entry) => (
        <EntryRow
          key={entry.key}
          entry={entry}
          name={data.contact.name}
          pots={fuelMonths}
          onOpen={onOpen}
          onOpenPending={onOpenPending}
          onOpenFuel={onOpenFuel}
        />
      )}
    />
  )
}

/**
 * One month at a time (the owner's « Un mois à la fois », 2026-12-30): the
 * arrows beside the title go from month to month, among those that hold a
 * flow; above the month's block what was left at its start, under it what
 * is left at its end (green they owe, orange he owes). It opens on the
 * newest month, whose end is what is left to settle today.
 */
function LedgerMonths({
  steps,
  row,
}: {
  steps: LedgerStep<LedgerEntry>[]
  row: (entry: LedgerEntry) => ReactNode
}) {
  const [month, setMonth] = useState<string | null>(null)
  const found = steps.findIndex((step) => step.month === month)
  const at = Math.max(found, 0)
  const step = steps[at]
  const name = stepName(step.month, currentMonth())
  const go = (to: number) => () => setMonth(steps[to].month)
  return (
    <section
      data-slot="ledger"
      aria-labelledby="ledger-title"
      className="space-y-[10px]"
    >
      <SectionTitle
        id="ledger-title"
        title="Les comptes"
        wrap
        tight
        end={
          <PeriodBar
            className={MONTH_KEYS}
            previous={{
              label: 'Mois précédent',
              disabled: at === steps.length - 1,
              onClick: go(at + 1),
            }}
            next={{
              label: 'Mois suivant',
              disabled: at === 0,
              onClick: go(at - 1),
            }}
          >
            <span
              data-slot="ledger-month"
              aria-live="polite"
              className="min-w-[4.2rem] text-center text-[0.8rem] max-[359px]:min-w-0 max-[359px]:text-[0.7rem] font-semibold whitespace-nowrap"
            >
              {name}
            </span>
          </PeriodBar>
        }
      />
      <div className="space-y-[10px]">
        {!step.first && (
          <Edge label="Au début du mois" cents={step.startCents} />
        )}
        <ul
          aria-label={formatMonth(step.month)}
          className={cn(LIST_BLOCK, 'space-y-0')}
        >
          {step.entries.map(row)}
        </ul>
        <Edge label="À la fin du mois" cents={step.endCents} />
      </div>
    </section>
  )
}

/** What was left to settle at an edge of the month. */
function Edge({ label, cents }: { label: string; cents: number }) {
  return (
    <p
      data-slot="ledger-edge"
      className="text-muted-foreground flex items-baseline justify-between gap-3 px-2 text-xs font-semibold"
    >
      <span>{label}</span>
      <span
        className={cn(
          'font-bold whitespace-nowrap tabular-nums',
          cents > 0 ? OWED_TONE : cents < 0 ? OWE_TONE : '',
        )}
      >
        {cents === 0 ? formatCents(0) : signedCents(cents)}
      </span>
    </p>
  )
}

function Amount({ cents, pale }: { cents: number; pale?: boolean }) {
  return (
    <AmountText
      cents={cents}
      whole="auto"
      tone={pale ? 'muted' : 'plain'}
      className={cn(
        'font-semibold',
        !pale && (cents < 0 ? OWE_TONE : OWED_TONE),
      )}
    />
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
  forgiven: { icon: HandHeartIcon, label: 'Abandonné', tone: '' },
} as const

/** A month of the shared fuel (#963), « en cours » while not written. */
function FuelEntry({
  entry,
  pots,
  onOpenFuel,
}: {
  entry: Extract<LedgerEntry, { kind: 'fuel' | 'fuelPending' }>
  pots: readonly FuelMonthDto[]
  onOpenFuel?: (month: string) => void
}) {
  return (
    <FuelRow
      cents={entry.cents}
      pale={entry.kind === 'fuelPending'}
      settled={entry.kind === 'fuel' ? entry.settled : null}
      potCents={pots.find((pot) => pot.month === entry.month)?.potCents}
      onOpen={onOpenFuel ? () => onOpenFuel(entry.month) : undefined}
    />
  )
}

function EntryRow({
  entry,
  name,
  pots,
  onOpen,
  onOpenPending,
  onOpenFuel,
}: {
  entry: LedgerEntry
  name: string
  pots: readonly FuelMonthDto[]
  onOpen: (item: ReceivableDto) => void
  onOpenPending: (claim: PendingClaimDto) => void
  onOpenFuel?: (month: string) => void
}) {
  const day = shortDay(entry.on)
  switch (entry.kind) {
    case 'fuel':
    case 'fuelPending':
      return <FuelEntry entry={entry} pots={pots} onOpenFuel={onOpenFuel} />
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
        <ExpectedRow expected={entry.expected} cents={entry.cents} day={day} />
      )
  }
}

/**
 * A fuel month (#963): « Essence », the pot it was cut from, the
 * contact's part; pale while the month is not over.
 */
function FuelRow({
  cents,
  pale,
  settled,
  potCents,
  onOpen,
}: {
  cents: number
  pale: boolean
  settled: 'paid' | 'forgiven' | null
  potCents: number | undefined
  onOpen?: () => void
}) {
  const mark = settled ? MARKS[settled] : null
  const props = {
    icon: (
      <Glyph className="bg-amber-500/15 text-amber-700 dark:text-amber-400">
        <FuelIcon />
      </Glyph>
    ),
    iconClassName: 'bg-transparent',
    className: cn(ROW, pale && 'opacity-60'),
    title: 'Essence',
    subtitle: (
      <span className="inline-flex items-center gap-1">
        {pale ? 'En cours' : null}
        {pale && potCents !== undefined ? ' · ' : null}
        {potCents !== undefined && (
          <span className="inline-flex items-center gap-0.5">
            <FuelIcon aria-hidden className="size-3" />
            {shortCents(potCents)}
          </span>
        )}
        {mark && (
          <mark.icon
            role="img"
            aria-label={mark.label}
            className={cn('size-3.5', mark.tone)}
          />
        )}
      </span>
    ),
    value: <Amount cents={cents} pale={pale} />,
  }
  if (!onOpen) return <StillRow {...props} />
  return (
    <ItemListRow asChild {...props}>
      <button type="button" className="w-full text-left" onClick={onOpen} />
    </ItemListRow>
  )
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

/**
 * A shared charge not booked yet: pale, not counted; once paid ahead
 * (#1038) « ✓ Réglé d’avance » and its amount in full colour.
 */
function ExpectedRow({
  expected,
  cents,
  day,
}: {
  expected: ExpectedRepaymentDto
  cents: number
  day: string
}) {
  const ahead = expected.receivedCents >= expected.expectedCents
  return (
    <StillRow
      icon={
        expected.categoryIcon ? (
          <CategoryIcon
            icon={expected.categoryIcon}
            color={expected.categoryColor}
          />
        ) : (
          <Glyph className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
            <CalendarClockIcon />
          </Glyph>
        )
      }
      title={expected.name}
      subtitle={
        ahead ? (
          <span className="inline-flex items-center gap-1">
            <CheckIcon aria-hidden className="size-3.5 text-emerald-600" />
            Réglé d’avance
          </span>
        ) : (
          `Prévu ${day}`
        )
      }
      value={<Amount cents={cents} pale={!ahead} />}
    />
  )
}
