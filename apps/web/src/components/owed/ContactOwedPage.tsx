import { Card, CardContent, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link2Icon, ReceiptTextIcon } from 'lucide-react'
import { useState } from 'react'
import type { ContactDto, ContactOwedDto, ReceivableDto } from '#/api/types.gen'
import { PageHeader } from '#/components/app-shell'
import { ROUTES } from '#/lib/routes'
import { AlwaysOffsetCard } from './AlwaysOffsetCard'
import { DebtArrow, DebtArrows } from './DebtArrows'
import { FuelMonthSheet } from './FuelMonthSheet'
import { useContactFuel } from './fuel-queries'
import { LedgerCard } from './LedgerCard'
import { AskLinkSheet, LinkStatus } from './LinkSheets'
import { OffsetOfferCard } from './OffsetOffer'
import { ComingUp, Settled, paidAhead, toCome } from './PaidAhead'
import { PayAheadSheet } from './PayAheadSheet'
import { PaidForMeSheet } from './PaidForMeSheet'
import { PendingClaimSheet } from './PendingClaim'
import { contactOwedQuery, owedErrorMessage } from './queries'
import { ReceivableSheet } from './ReceivableSheet'
import { RepaymentRequest } from './RepaymentRequest'
import { SharedMonthlyCard } from './SharedMonthlyCard'

/**
 * A person's page (#359; structure: the owner's « A · À régler d'abord » with his « D · Les comptes »,
 * 2026-12-11): where they stand (the arrows, « Compenser » or « Demander »),
 * then « Les comptes », every flow between them signed by month whose sum is
 * what is left, what is shared each month, and « Toujours compenser ».
 * Their charges still to come sit under where they stand, with « Régler
 * d'avance » (#1070, the owner's « A · Balance »).
 */
export function ContactOwedPage({ contactId }: { contactId: string }) {
  const detail = useQuery(contactOwedQuery(contactId))
  const [open, setOpen] = useState<ReceivableDto | null>(null)
  const [pendingOpen, setPendingOpen] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [linking, setLinking] = useState(false)
  const [fuelOpen, setFuelOpen] = useState<string | null>(null)
  const fuel = useContactFuel(contactId)
  const [payingAhead, setPayingAhead] = useState(false)
  const back = {
    label: 'Dépenses partagées',
    to: ROUTES.owed,
  } as const

  if (detail.isPending) {
    return (
      <div className="@container space-y-6">
        <PageHeader title="…" back={back} />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    )
  }
  if (detail.isError) {
    return (
      <div className="@container space-y-6">
        <PageHeader title="Contact" back={back} />
        <p className="text-destructive text-sm">
          {owedErrorMessage(detail.error)}
        </p>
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
  const coming = toCome(data.expected)
  const pendingClaim =
    data.pendingClaims.find((claim) => claim.claimId === pendingOpen) ?? null
  return (
    <div className="@container space-y-6">
      <PageHeader
        title={contact.name}
        back={back}
        actions={[
          {
            label: 'Quelqu’un a payé pour moi',
            icon: <ReceiptTextIcon />,
            onSelect: () => setAdding(true),
          },
          ...(contact.link === null && contact.archivedAt === null
            ? [
                {
                  label: 'Relier à son compte Capi',
                  icon: <Link2Icon />,
                  onSelect: () => setLinking(true),
                },
              ]
            : []),
        ]}
      />
      <LinkStatus contact={contact} />
      {/* The two directions as arrows, with « Compenser » when both are
          open (#950, the owner's « B · Les flèches seules »); one arrow
          alone when only one way is left, « Demander » under it. */}
      {data.offer ? (
        <>
          <OffsetOfferCard offer={data.offer} />
          <RepaymentRequest contact={contact} />
        </>
      ) : (
        <Card size="sm">
          <CardContent className="space-y-4">
            <Balance contact={contact} expected={data.expected} />
            {coming.length > 0 && (
              <ComingUp
                charges={coming}
                onPayAhead={() => setPayingAhead(true)}
              />
            )}
            <RepaymentRequest contact={contact} />
          </CardContent>
        </Card>
      )}
      <LedgerCard
        data={data}
        fuelMonths={fuel.months}
        onOpen={setOpen}
        onOpenPending={(claim) => setPendingOpen(claim.claimId)}
        onOpenFuel={fuel.share ? setFuelOpen : undefined}
      />
      {data.sharedItems.length > 0 && (
        <SharedMonthlyCard
          name={contact.name}
          items={data.sharedItems}
          expected={data.expected}
        />
      )}
      <AlwaysOffsetCard data={data} />

      <FuelMonthSheet
        share={fuel.share}
        month={fuel.months.find((month) => month.month === fuelOpen) ?? null}
        onOpenChange={(next) => {
          if (!next) setFuelOpen(null)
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
      <PaidForMeSheet
        open={adding}
        onOpenChange={setAdding}
        initial={{ person: { contactId: contact.id, name: contact.name } }}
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

/**
 * Where they stand: one arrow when only one way is open (or none), both
 * when the two are (an offset then is offered above instead).
 */
function Balance({
  contact,
  expected,
}: {
  contact: ContactDto
  expected: ContactOwedDto['expected']
}) {
  const { name, owedToMeCents, iOweCents } = contact
  if (owedToMeCents === 0 && iOweCents === 0) {
    return (
      <Settled
        name={name}
        ahead={paidAhead(expected)}
        coming={toCome(expected).length > 0}
      />
    )
  }
  if (owedToMeCents > 0 && iOweCents === 0) {
    return <DebtArrow name={name} direction="in" cents={owedToMeCents} />
  }
  if (iOweCents > 0 && owedToMeCents === 0) {
    return <DebtArrow name={name} direction="out" cents={iOweCents} />
  }
  return (
    <DebtArrows
      name={name}
      owedToMeCents={owedToMeCents}
      iOweCents={iOweCents}
    />
  )
}
