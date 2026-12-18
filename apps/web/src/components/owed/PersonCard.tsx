import { Button } from '@capi/ui'
import { ArrowLeftRightIcon, XIcon } from 'lucide-react'
import type { OffsetProposalDto } from '#/api/types.gen'
import { offsetOutcome, useOffset } from './OffsetOffer'
import { OwedTalkBar } from './OwedTalkBar'
import type { PersonLine } from './PersonRow'
import { PersonLink } from './PersonRow'

/**
 * One person of « Dépenses partagées », one white block (the owner,
 * 2026-12-18: « un élément par contact », the offsets no longer in a list
 * of their own): their row to their page and, when they owe each other
 * both ways, the two-way bar of their page (#1179) with « Compenser » and
 * ✕ (left for later) under it (« B · Barre deux sens »).
 */
export function PersonCard({
  person,
  offer,
  onIgnore,
}: {
  person: PersonLine
  offer: OffsetProposalDto | undefined
  onIgnore: () => void
}) {
  return (
    <li className="glass-card rounded-card p-1">
      <PersonLink person={person} />
      {offer && <Offset offer={offer} onIgnore={onIgnore} />}
    </li>
  )
}

function Offset({
  offer,
  onIgnore,
}: {
  offer: OffsetProposalDto
  onIgnore: () => void
}) {
  const offset = useOffset()
  return (
    <div className="space-y-3 px-3 pt-1 pb-3">
      <OwedTalkBar
        name={offer.contactName}
        owedToMeCents={offer.owedToMeCents}
        iOweCents={offer.iOweCents}
        comingIn={null}
        comingOut={null}
      />
      <p className="sr-only">Après compensation : {offsetOutcome(offer)}.</p>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          className="flex-1"
          iconStart={<ArrowLeftRightIcon />}
          loading={offset.isPending}
          onClick={() => offset.mutate(offer)}
        >
          Compenser
        </Button>
        <Button
          type="button"
          variant="secondary"
          iconOnly
          aria-label="Ignorer"
          title="Ignorer"
          iconStart={<XIcon />}
          onClick={onIgnore}
        />
      </div>
    </div>
  )
}
