import {
  Button,
  EmptyState,
  SegmentedControl,
  SegmentedControlItem,
  Skeleton,
  cn,
} from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import {
  CalendarClockIcon,
  CheckIcon,
  HandCoinsIcon,
  ReceiptTextIcon,
} from 'lucide-react'
import { useState } from 'react'
import type {
  ExpectedRepaymentDto,
  OffsetProposalDto,
  OwedListDto,
} from '#/api/types.gen'
import { PageHeader } from '#/components/app-shell'
import { formatCents } from '#/lib/money'
import { ROW_LIST } from '#/lib/row-list'
import type { OwedSide } from './format'
import { LinkRequestCard } from './LinkSheets'
import { OffsetOfferCard } from './OffsetOffer'
import { PaidForMeSheet } from './PaidForMeSheet'
import { personLines, PersonRow, TONE } from './PersonRow'
import { owedErrorMessage, owedSummaryQuery } from './queries'

/**
 * « Dépenses partagées » (#359): what people owe the owner and what he owes
 * them, two lists (owner's « B. Deux listes »). Each list (the owner's
 * « A · Une ligne par personne », 2026-12-05): one total, green for what is
 * owed to him and orange for what he owes, then one row per person with
 * this month's shared charges still to come beside it, the people all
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
  // What is owed now, as on a person's page; what is to come apart.
  const total = open.reduce((sum, person) => sum + person.row.owedCents, 0)
  const toCome = open.reduce((sum, person) => sum + person.toComeCents, 0)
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
          {toCome > 0 && (
            <span
              className={cn(
                'flex items-center gap-1 text-sm font-medium tabular-nums [&_svg]:size-3.5',
                tone.pale,
              )}
            >
              <CalendarClockIcon aria-hidden="true" />
              {`+${formatCents(toCome)}`}
              <span className="text-muted-foreground font-normal">prévus</span>
            </span>
          )}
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
