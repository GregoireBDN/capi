import { Link } from '@tanstack/react-router'
import { Button, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link2Icon, PencilIcon } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import type { ContactOwedDto, ReceivableDto } from '#/api/types.gen'
import { PageHeader } from '#/components/app-shell'
import { ROUTES } from '#/lib/routes'
import { LoadError } from '#/components/errors'
import { ContactEditor } from './ContactEditor'
import { ContactTile } from './ContactTile'
import { FuelMonthSheet } from './FuelMonthSheet'
import { useContactFuel } from './fuel-queries'
import { LedgerCard } from './LedgerCard'
import { AskLinkSheet, LinkStatus } from './LinkSheets'
import { PayAheadSheet } from './PayAheadSheet'
import { PaidForMeEditor } from './paid-for-me-slot'
import { PendingClaimSheet } from './PendingClaim'
import { PersonSettings } from './PersonSettings'
import { PersonSummary, PersonWay } from './PersonSummary'
import { contactOwedQuery } from './queries'
import { ReceivableSheet } from './ReceivableSheet'

/** The app's gap between the blocks of a person's page (#1829). */
const PAGE = '@container space-y-[28px]'

/**
 * A person's page (#359; structure: the owner's « A · À régler d'abord » with his « D · Les comptes »,
 * 2026-12-11; direction E without cards on top, #1179): where they stand as
 * a big figure with the arrows small under it and their charges to come
 * (`PersonSummary`), then « Les comptes », every flow between them signed by
 * month and what was left before it, then what is set with them, without a
 * figure (`PersonSettings`).
 */
export function ContactOwedPage({
  contactId,
  askedMonth,
  sharedMarks,
  onAskedClosed,
}: {
  contactId: string
  /** The fuel month an answer of Capi leads to (#1713), opened. */
  askedMonth?: string
  /** What is shared with them (`SharedMarks`, of `usual-share`). */
  sharedMarks: ReactNode
  onAskedClosed: () => void
}) {
  const detail = useQuery(contactOwedQuery(contactId))
  const [open, setOpen] = useState<ReceivableDto | null>(null)
  const [pendingOpen, setPendingOpen] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [linking, setLinking] = useState(false)
  const [editing, setEditing] = useState(false)
  const [tappedMonth, setFuelOpen] = useState<string | null>(null)
  const fuelOpen = tappedMonth ?? askedMonth
  const fuel = useContactFuel(contactId)
  const [payingAhead, setPayingAhead] = useState(false)
  const back = {
    label: 'Remboursements',
    to: ROUTES.owed,
  } as const

  if (detail.isPending) {
    return (
      <div className={PAGE}>
        <PageHeader title="…" back={back} />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    )
  }
  if (detail.isError) {
    return (
      <div className={PAGE}>
        <PageHeader title="Contact" back={back} />
        <LoadError
          error={detail.error}
          onRetry={() => detail.refetch()}
          goneTitle="Contact introuvable"
          fallback={
            <Button asChild size="lg">
              <Link to={ROUTES.owed}>Remboursements</Link>
            </Button>
          }
        />
      </div>
    )
  }
  const data: ContactOwedDto = detail.data
  const { contact } = data
  // The item open in the sheet, as refreshed after a change.
  const current =
    open &&
    [
      ...data.owedToMe.open,
      ...data.owedToMe.history,
      ...data.iOwe.open,
      ...data.iOwe.history,
    ].find((item) => item.id === open.id)
  const pendingClaim =
    data.pendingClaims.find((claim) => claim.claimId === pendingOpen) ?? null
  return (
    <div className={PAGE}>
      <PageHeader
        title={contact.name}
        description={<PersonWay data={data} />}
        back={back}
        leading={<ContactTile name={contact.name} />}
        main={{
          label: 'Quelqu’un a payé pour moi',
          onSelect: () => setAdding(true),
        }}
        actions={[
          ...(contact.link === null && contact.archivedAt === null
            ? [
                {
                  label: 'Relier à son compte Capi',
                  icon: <Link2Icon />,
                  onSelect: () => setLinking(true),
                },
              ]
            : []),
          {
            label: 'Modifier le contact',
            icon: <PencilIcon />,
            onSelect: () => setEditing(true),
          },
        ]}
      />
      <PersonSummary data={data} onPayAhead={() => setPayingAhead(true)} />
      <LedgerCard
        data={data}
        fuelMonths={fuel.months}
        onOpen={setOpen}
        onOpenPending={(claim) => setPendingOpen(claim.claimId)}
        onOpenFuel={fuel.share ? setFuelOpen : undefined}
      />
      <PersonSettings data={data} sharedMarks={sharedMarks} />
      <LinkStatus contact={contact} />
      <ContactEditor
        editing={editing ? contact : null}
        onClose={() => setEditing(false)}
      />

      <FuelMonthSheet
        share={fuel.share}
        month={fuel.months.find((month) => month.month === fuelOpen) ?? null}
        onOpenChange={(next) => {
          if (next) return
          setFuelOpen(null)
          if (askedMonth) onAskedClosed()
        }}
      />
      <PendingClaimSheet
        claim={pendingClaim}
        contactName={contact.name}
        onOpenChange={(next) => {
          if (!next) setPendingOpen(null)
        }}
      />
      <ReceivableSheet
        item={current ?? null}
        onOpenChange={(next) => {
          if (!next) setOpen(null)
        }}
      />
      <PaidForMeEditor
        open={adding}
        onOpenChange={setAdding}
        person={{ contactId: contact.id, name: contact.name }}
      />
      <PayAheadSheet
        contactId={contact.id}
        name={contact.name}
        open={payingAhead}
        onOpenChange={setPayingAhead}
      />
      <AskLinkSheet
        contact={contact}
        open={linking}
        onOpenChange={setLinking}
      />
    </div>
  )
}
