import { Skeleton } from '@capi/ui'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CameraIcon, Link2Icon, ReceiptTextIcon } from 'lucide-react'
import { useState } from 'react'
import type { ContactOwedDto, ReceivableDto } from '#/api/types.gen'
import { PageHeader, PageTile } from '#/components/app-shell'
import { ROUTES } from '#/lib/routes'
import { AutomaticCard } from './AutomaticCard'
import { contactColor, initialsOf } from './ContactAvatar'
import { contactPhotoQuery, setContactPhoto } from './contact-photo'
import { useCropFlow } from './ContactPhotoField'
import { FuelMonthSheet } from './FuelMonthSheet'
import { useContactFuel } from './fuel-queries'
import { LedgerCard } from './LedgerCard'
import { AskLinkSheet, LinkStatus } from './LinkSheets'
import { PayAheadSheet } from './PayAheadSheet'
import { PaidForMeSheet } from './PaidForMeSheet'
import { PendingClaimSheet } from './PendingClaim'
import { PersonSummary } from './PersonSummary'
import { afterOwedChanged, contactOwedQuery, owedErrorMessage } from './queries'
import { ReceivableSheet } from './ReceivableSheet'
import { SharedMonthlyCard } from './SharedMonthlyCard'

/**
 * A person's page (#359; structure: the owner's « A · À régler d'abord » with his « D · Les comptes »,
 * 2026-12-11; direction E without cards on top, #1179): where they stand as
 * a big figure with the arrows small under it and their charges to come
 * (`PersonSummary`), then « Les comptes », every flow between them signed by
 * month whose sum is what is left, what is shared each month, and
 * « Automatique ».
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
  // Their photo in the tile (#1227).
  const photo =
    useQuery(
      contactPhotoQuery(detail.data?.contact ?? { id: '', photoAt: null }),
    ).data ?? null
  // TEMPORARY (#1227 mockups, direction B): the photo from the page's menu.
  const queryClient = useQueryClient()
  const photoFlow = useCropFlow(
    (jpeg) =>
      void setContactPhoto(contactId, jpeg).then(() =>
        afterOwedChanged(queryClient),
      ),
  )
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
  const pendingClaim =
    data.pendingClaims.find((claim) => claim.claimId === pendingOpen) ?? null
  return (
    <div className="@container space-y-6">
      <PageHeader
        title={contact.name}
        back={back}
        // Their disc is the way back, with the small « ‹ » badge
        // (`PageTile` `back`, the owner, 2026-12-19).
        leading={
          <PageTile
            icon={
              photo ? (
                <img
                  src={photo}
                  alt=""
                  className="absolute inset-0 size-full rounded-[inherit] object-cover"
                />
              ) : (
                <span className="text-lg font-bold">
                  {initialsOf(contact.name)}
                </span>
              )
            }
            color={contactColor(contact.name)}
            back
          />
        }
        actions={[
          ...(typeof window !== 'undefined' &&
          localStorage.getItem('maquette-1227') === 'b'
            ? [
                {
                  label: photo ? 'Changer la photo' : 'Ajouter une photo',
                  icon: <CameraIcon />,
                  onSelect: photoFlow.open,
                },
              ]
            : []),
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
      {photoFlow.input}
      {photoFlow.sheet}
      <LinkStatus contact={contact} />
      <PersonSummary data={data} onPayAhead={() => setPayingAhead(true)} />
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
      <AutomaticCard data={data} />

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
