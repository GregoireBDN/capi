import { Button, EmptyState, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { CheckIcon, ReceiptTextIcon, UsersRoundIcon } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import type { OffsetProposalDto, OwedSummaryDto } from '#/api/types.gen'
import { PageHeader, PageTile } from '#/components/app-shell'
import { SectionTitle } from '#/components/shared'
import { ROW_LIST } from '#/lib/row-list'
import { LinkRequestCard } from './LinkSheets'
import { OffsetOfferCard } from './OffsetOffer'
import { PaidForMeSheet } from './PaidForMeSheet'
import { personLines, PersonRow } from './PersonRow'
import { owedErrorMessage, owedSummaryQuery } from './queries'

/**
 * « Dépenses partagées » (#359; the owner's « A · Balance », #1070, without
 * its totals card, 2026-12-13): no tabs, no subtitle, one row per person
 * with where they stand both ways as one signed figure and their shared charges to come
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
        // E (#1096): the Menu tile's icon on a primary tile, like Budget.
        leading={<PageTile icon={<UsersRoundIcon />} />}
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
            <section aria-labelledby="owed-offers" className="space-y-2">
              <SectionTitle id="owed-offers" title="À compenser" />
              {offers.map((offer) => (
                <OffsetOfferCard
                  key={offer.contactId}
                  offer={offer}
                  onIgnore={() =>
                    setIgnored((keys) => [...keys, offerKey(offer)])
                  }
                />
              ))}
            </section>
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

/** One row per person, then the offers (`children`). */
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
      {open.length > 0 && (
        <ul className={ROW_LIST} aria-label="Par personne">
          {open.map((person) => (
            <PersonRow key={person.contactId} person={person} />
          ))}
        </ul>
      )}
      {settled.length > 0 && (
        // Its title on the page, above its block (E, #1096).
        <section aria-labelledby="owed-settled" className="space-y-1">
          <SectionTitle id="owed-settled" title="Tout réglé" />
          <ul className={ROW_LIST}>
            {settled.map((person) => (
              <PersonRow key={person.contactId} person={person} />
            ))}
          </ul>
        </section>
      )}
      {children}
    </>
  )
}
