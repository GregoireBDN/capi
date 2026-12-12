import { Button, Card, CardContent, EmptyState, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  ReceiptTextIcon,
} from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import type { OffsetProposalDto, OwedSummaryDto } from '#/api/types.gen'
import { PageHeader } from '#/components/app-shell'
import { ROW_LIST } from '#/lib/row-list'
import { OWE_TONE, OWED_TONE, shortCents } from './DebtArrows'
import { LinkRequestCard } from './LinkSheets'
import { OffsetOfferCard } from './OffsetOffer'
import { PaidForMeSheet } from './PaidForMeSheet'
import { personLines, PersonRow } from './PersonRow'
import { owedErrorMessage, owedSummaryQuery } from './queries'

/**
 * « Dépenses partagées » (#359; the owner's « A · Balance », #1042): no
 * tabs, the two totals face to face (« ← On me doit » green, « Je dois → »
 * orange) over one two-colour bar, then one row per person with where they
 * stand both ways as one signed figure and their shared charges to come
 * beside it, the people all settled below. Under them, « Compenser avec
 * Camille ? » for each person owed both ways (#484). Outside the net worth.
 */
export function OwedPage() {
  const summary = useQuery(owedSummaryQuery)
  const [adding, setAdding] = useState(false)
  // Offers left for later, until the figures change.
  const [ignored, setIgnored] = useState<string[]>([])
  const offers = (summary.data?.offers ?? []).filter(
    (offer) => !ignored.includes(offerKey(offer)),
  )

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
      {(summary.data?.linkRequests ?? []).map((request) => (
        <LinkRequestCard key={request.id} request={request} />
      ))}

      {summary.isPending ? (
        <Skeleton className="h-48 w-full rounded-xl" />
      ) : summary.isError ? (
        <p className="text-destructive text-sm">
          {owedErrorMessage(summary.error)}
        </p>
      ) : (
        <People summary={summary.data} onAdd={() => setAdding(true)}>
          {offers.length > 0 && (
            <div className="space-y-2">
              {offers.map((offer) => (
                <OffsetOfferCard
                  key={offer.contactId}
                  offer={offer}
                  onIgnore={() =>
                    setIgnored((keys) => [...keys, offerKey(offer)])
                  }
                />
              ))}
            </div>
          )}
        </People>
      )}

      <PaidForMeSheet open={adding} onOpenChange={setAdding} />
    </div>
  )
}

/** An offer is left for later until its figures change. */
function offerKey(offer: OffsetProposalDto): string {
  return `${offer.contactId}:${offer.owedToMeCents}:${offer.iOweCents}`
}

/** The two totals, one row per person, then the offers (`children`). */
function People({
  summary,
  onAdd,
  children,
}: {
  summary: OwedSummaryDto
  onAdd: () => void
  children: ReactNode
}) {
  const { open, settled } = personLines(summary)
  if (open.length + settled.length === 0) {
    return (
      <EmptyState
        icon={<CheckIcon />}
        title="Rien à régler avec personne"
        actions={
          <Button iconStart={<ReceiptTextIcon />} onClick={onAdd}>
            Quelqu’un a payé pour moi
          </Button>
        }
      />
    )
  }
  return (
    <>
      <Totals
        owedCents={summary.owedToMe.contacts.reduce(
          (sum, row) => sum + row.owedCents,
          0,
        )}
        oweCents={summary.iOwe.contacts.reduce(
          (sum, row) => sum + row.owedCents,
          0,
        )}
      />
      {open.length > 0 && (
        <ul className={ROW_LIST} aria-label="Par personne">
          {open.map((person) => (
            <PersonRow key={person.contactId} person={person} />
          ))}
        </ul>
      )}
      {settled.length > 0 && (
        <ul className={ROW_LIST} aria-label="Tout réglé">
          {settled.map((person) => (
            <PersonRow key={person.contactId} person={person} />
          ))}
        </ul>
      )}
      {children}
    </>
  )
}

/**
 * « ← On me doit » and « Je dois → » face to face, over one bar split in
 * their proportion (grey when both are 0).
 */
function Totals({
  owedCents,
  oweCents,
}: {
  owedCents: number
  oweCents: number
}) {
  const total = owedCents + oweCents
  return (
    <Card size="sm">
      <CardContent className="space-y-3">
        <div className="flex items-end justify-between gap-2">
          <span className="flex min-w-0 flex-col">
            <span className="text-muted-foreground inline-flex items-center gap-1 text-sm whitespace-nowrap [&_svg]:size-4">
              <ArrowLeftIcon aria-hidden="true" />
              On me doit
            </span>
            <span
              className={`text-lg font-bold whitespace-nowrap tabular-nums @[340px]:text-2xl ${owedCents > 0 ? OWED_TONE : 'text-muted-foreground'}`}
            >
              {shortCents(owedCents)}
            </span>
          </span>
          <span className="flex min-w-0 flex-col items-end">
            <span className="text-muted-foreground inline-flex items-center gap-1 text-sm whitespace-nowrap [&_svg]:size-4">
              Je dois
              <ArrowRightIcon aria-hidden="true" />
            </span>
            <span
              className={`text-lg font-bold whitespace-nowrap tabular-nums @[340px]:text-2xl ${oweCents > 0 ? OWE_TONE : 'text-muted-foreground'}`}
            >
              {shortCents(oweCents)}
            </span>
          </span>
        </div>
        <div aria-hidden="true" className="flex h-3 gap-1">
          {total === 0 ? (
            <span className="bg-muted flex-1 rounded-full" />
          ) : (
            <>
              {owedCents > 0 && (
                <span
                  className="min-w-3 rounded-full bg-emerald-500"
                  style={{ width: `${(owedCents / total) * 100}%` }}
                />
              )}
              {oweCents > 0 && (
                <span className="min-w-3 flex-1 rounded-full bg-orange-500" />
              )}
            </>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
