import { cn } from '@capi/ui'
import { CheckIcon, Link2Icon } from 'lucide-react'
import type { ContactDto } from '#/api/types.gen'
import { ROW_BUTTON } from '#/lib/row-list'
import { ContactAvatar } from './ContactAvatar'
import { OWE_TONE, OWED_TONE, shortCents } from './DebtArrows'

/**
 * « Sur Capi »: the contact is linked to a Capi user (#561), told apart at
 * a glance on Réglages › Contacts and in their editor (#1783).
 */
export function OnCapiPill() {
  return (
    <span className="bg-month-band text-primary inline-flex h-6 items-center gap-1.5 rounded-full pr-2.5 pl-1 text-xs font-semibold whitespace-nowrap">
      <span
        aria-hidden
        className="bg-primary text-primary-foreground grid size-4 place-items-center rounded-full"
      >
        <Link2Icon className="size-2.5" strokeWidth={2.6} />
      </span>
      Sur Capi
    </span>
  )
}

/**
 * Where a contact stands, both ways, nothing offset (#1230): green what
 * they owe, orange what the owner owes them, a grey ✓ when even.
 */
function Figures({ contact }: { contact: ContactDto }) {
  const { owedToMeCents, iOweCents } = contact
  if (owedToMeCents <= 0 && iOweCents <= 0) {
    return (
      <span className="text-muted-foreground shrink-0">
        <CheckIcon aria-hidden className="size-4" />
        <span className="sr-only">Tout réglé</span>
      </span>
    )
  }
  return (
    // On a narrow phone the figures go under the name, side by side.
    <span className="grid shrink-0 justify-items-end gap-x-3 gap-y-0.5 font-semibold whitespace-nowrap tabular-nums @max-[300px]:flex @max-[300px]:w-full @max-[300px]:justify-end">
      {owedToMeCents > 0 && (
        <span className={OWED_TONE}>
          <span className="sr-only">vous doit </span>
          {`+${shortCents(owedToMeCents)}`}
        </span>
      )}
      {iOweCents > 0 && (
        <span className={OWE_TONE}>
          <span className="sr-only">vous lui devez </span>
          {`−${shortCents(iOweCents)}`}
        </span>
      )}
    </span>
  )
}

/**
 * One contact of Réglages › Contacts in a card of their own (#1783, the
 * owner's « Une carte par personne », 2026-12-30): their disc, their name,
 * « Sur Capi » under it when linked, what is owed each way at the end. A
 * tap opens their editor. No grey sentence, nothing cut at 320px.
 */
export function ContactCard({
  contact,
  onOpen,
}: {
  contact: ContactDto
  onOpen: (contact: ContactDto) => void
}) {
  return (
    <li
      className={cn(
        'card-surface rounded-card @container p-1',
        contact.archivedAt && 'opacity-60',
      )}
    >
      <button
        type="button"
        className={cn(
          ROW_BUTTON,
          'flex min-h-16 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2',
        )}
        onClick={() => onOpen(contact)}
      >
        <ContactAvatar name={contact.name} className="size-11 text-base" />
        <span className="grid min-w-0 flex-1 justify-items-start gap-1">
          <span className="max-w-full truncate font-semibold">
            {contact.name}
          </span>
          {contact.link?.state === 'linked' && <OnCapiPill />}
        </span>
        <Figures contact={contact} />
      </button>
    </li>
  )
}
