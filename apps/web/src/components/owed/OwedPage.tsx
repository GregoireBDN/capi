import { Button, EmptyState, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { CheckIcon, ReceiptTextIcon, UsersRoundIcon } from 'lucide-react'
import { useState } from 'react'
import type { OwedSummaryDto } from '#/api/types.gen'
import { PageHeader, PageTile } from '#/components/app-shell'
import { SectionTitle } from '#/components/shared'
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
        <People summary={summary.data} onAdd={() => setAdding(true)} />
      )}

      <PaidForMeSheet open={adding} onOpenChange={setAdding} />
    </div>
  )
}

/**
 * One row per person with something open, flat on the page (the owner,
 * 2026-12-18: no cards), then the people all settled under their title.
 */
function People({
  summary,
  onAdd,
}: {
  summary: OwedSummaryDto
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
        <ul className="space-y-1" aria-label="Par personne">
          {open.map((person) => (
            <PersonCard key={person.contactId} person={person} />
          ))}
        </ul>
      )}
      {settled.length > 0 && (
        // Its title on the page, above its block (E, #1096).
        <section aria-labelledby="owed-settled" className="space-y-1">
          <SectionTitle id="owed-settled" title="Tout réglé" />
          <ul className="space-y-1">
            {settled.map((person) => (
              <PersonRow key={person.contactId} person={person} />
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
