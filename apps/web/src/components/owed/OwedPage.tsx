import { Button, EmptyState, Skeleton } from '@capi/ui'
import { personLines } from '@capi/shared/owed'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import {
  CheckIcon,
  ReceiptTextIcon,
  UsersIcon,
  UsersRoundIcon,
} from 'lucide-react'
import { useState } from 'react'
import type { OwedSummaryDto } from '#/api/types.gen'
import { menuPageLead, PageHeader } from '#/components/app-shell'
import { SectionTitle } from '#/components/shared'
import { LoadError } from '#/components/errors'
import { ROUTES } from '#/lib/routes'
import { LinkRequestCard } from './LinkSheets'
import { PersonCard } from './PersonCard'
import { PaidForMeEditor } from './paid-for-me-slot'
import { owedSummaryQuery } from './queries'

/**
 * « Remboursements » (#359; the owner's « A · Balance », #1070, without
 * its totals card, 2026-12-13): no tabs, no subtitle, one card per person
 * (the owner, 2026-12-18: « chacun sa carte », no bar, no « Compenser »)
 * with where they stand both ways as one signed figure and their shared
 * charges to come beside it, everything entered counted (#1230). The
 * people all settled below. Outside the net worth.
 */
export function OwedPage() {
  const summary = useQuery(owedSummaryQuery)
  const [adding, setAdding] = useState(false)
  const navigate = useNavigate()

  return (
    <div className="@container space-y-6">
      <PageHeader
        title="Remboursements"
        {...menuPageLead(<UsersRoundIcon />)}
        main={{
          label: 'Quelqu’un a payé pour moi',
          onSelect: () => setAdding(true),
        }}
        actions={[
          {
            label: 'Contacts',
            icon: <UsersIcon />,
            onSelect: () => void navigate({ to: ROUTES.settingsContacts }),
          },
        ]}
      />
      {(summary.data?.linkRequests ?? []).map((request) => (
        <LinkRequestCard key={request.id} request={request} />
      ))}

      {summary.isPending ? (
        <Skeleton className="h-48 w-full rounded-xl" />
      ) : summary.isError ? (
        <LoadError error={summary.error} onRetry={() => summary.refetch()} />
      ) : (
        <People summary={summary.data} onAdd={() => setAdding(true)} />
      )}

      <PaidForMeEditor open={adding} onOpenChange={setAdding} />
    </div>
  )
}

/**
 * One card per person with something open, then those all settled under
 * their title.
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
        <ul className="space-y-2" aria-label="Par personne">
          {open.map((person) => (
            <PersonCard key={person.contactId} person={person} />
          ))}
        </ul>
      )}
      {settled.length > 0 && (
        // Its title on the page, above its block (E, #1096).
        <section aria-labelledby="owed-settled" className="space-y-1">
          <SectionTitle id="owed-settled" title="Tout réglé" />
          <ul className="space-y-2">
            {settled.map((person) => (
              <PersonCard key={person.contactId} person={person} />
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
