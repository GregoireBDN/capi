import { Button, EmptyState, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { CheckIcon, ReceiptTextIcon, UsersRoundIcon } from 'lucide-react'
import { useState } from 'react'
import type { OffsetProposalDto, OwedSummaryDto } from '#/api/types.gen'
import { PageHeader, PageTile } from '#/components/app-shell'
import { SectionTitle } from '#/components/shared'
import { ROW_LIST } from '#/lib/row-list'
import { LinkRequestCard } from './LinkSheets'
import { PersonCard } from './PersonCard'
import { PaidForMeSheet } from './PaidForMeSheet'
import { personLines, PersonRow } from './PersonRow'
import { owedErrorMessage, owedSummaryQuery } from './queries'

/**
 * « Dépenses partagées » (#359; the owner's « A · Balance », #1070, without
 * its totals card, 2026-12-13): no tabs, no subtitle, one block per person
 * with where they stand both ways as one signed figure and their shared
 * charges to come beside it and, for a person owed both ways, the offset
 * inside their block (#484; the owner, 2026-12-18), the people all settled
 * below. Outside the net worth.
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
        <People
          summary={summary.data}
          offers={offers}
          onIgnore={(offer) => setIgnored((keys) => [...keys, offerKey(offer)])}
          onAdd={() => setAdding(true)}
        />
      )}

      <PaidForMeSheet open={adding} onOpenChange={setAdding} />
    </div>
  )
}

/** An offer is left for later until its figures change. */
function offerKey(offer: OffsetProposalDto): string {
  return `${offer.contactId}:${offer.owedToMeCents}:${offer.iOweCents}`
}

/**
 * One block per person with something open (the owner, 2026-12-18), its
 * offset inside it; then the people all settled in one block.
 */
function People({
  summary,
  offers,
  onIgnore,
  onAdd,
}: {
  summary: OwedSummaryDto
  offers: OffsetProposalDto[]
  onIgnore: (offer: OffsetProposalDto) => void
  onAdd: () => void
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
        <ul className="space-y-2" aria-label="Par personne">
          {open.map((person) => {
            const offer = offers.find((o) => o.contactId === person.contactId)
            return (
              <PersonCard
                key={person.contactId}
                person={person}
                offer={offer}
                onIgnore={() => offer && onIgnore(offer)}
              />
            )
          })}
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
    </>
  )
}
