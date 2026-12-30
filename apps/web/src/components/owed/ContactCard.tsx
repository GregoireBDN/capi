import { CategoryIcon, cn, Switch } from '@capi/ui'
import { wordsCount } from '@capi/shared/people'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArrowDownLeftIcon,
  ChevronRightIcon,
  HandCoinsIcon,
  Link2Icon,
  PencilIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import type { ContactDto } from '#/api/types.gen'
import { ROW_BUTTON } from '#/lib/row-list'
import { toast } from '#/lib/toast'
import { ContactAvatar } from './ContactAvatar'
import { AskLinkSheet } from './LinkSheets'
import { afterOwedChanged, owedErrorMessage, updateContact } from './queries'

/**
 * « Sur Capi »: the contact is linked to a Capi user (#561), said under
 * their photo in their editor (#1783).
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

const ROW = 'flex min-h-11 items-center gap-2 px-2'

/** One setting of a contact: its tinted icon, its name, what goes at the end. */
function SettingLine({
  icon,
  color,
  label,
  children,
}: {
  icon: LucideIcon
  color: string
  label: ReactNode
  children: ReactNode
}) {
  return (
    <>
      <CategoryIcon
        icon={null}
        color={color}
        fallback={icon}
        className="size-6"
      />
      {/* Never cut: what follows it gives way. */}
      <span className="shrink-0 grow font-medium whitespace-nowrap">
        {label}
      </span>
      {children}
    </>
  )
}

/** « Sur Capi »: « Relié », the request waiting, or the key that asks. */
function LinkLine({ contact }: { contact: ContactDto }) {
  const [asking, setAsking] = useState(false)
  const state = contact.link?.state
  return (
    <div className={ROW}>
      <SettingLine icon={Link2Icon} color="var(--primary)" label="Sur Capi">
        {state === 'linked' && (
          <span className="text-primary font-semibold">Relié</span>
        )}
        {state === 'asked' && (
          <span className="text-muted-foreground">En attente</span>
        )}
        {!state && (
          <button
            type="button"
            aria-label={`Relier ${contact.name} à son compte Capi`}
            className="bg-month-band text-primary hover:bg-primary/15 focus-visible:ring-ring/50 touch-hitbox relative inline-flex h-8 shrink-0 items-center rounded-full px-3.5 text-sm font-semibold outline-none focus-visible:ring-[3px]"
            onClick={() => setAsking(true)}
          >
            <span className="cap-trim">Relier</span>
          </button>
        )}
      </SettingLine>
      <AskLinkSheet contact={contact} open={asking} onOpenChange={setAsking} />
    </div>
  )
}

/** « Régler d’avance » (#1070), turned on and off where it is read. */
function PayAheadLine({ contact }: { contact: ContactDto }) {
  const queryClient = useQueryClient()
  const id = `pay-ahead-${contact.id}`
  const ahead = useMutation({
    mutationFn: (alwaysPayAhead: boolean) =>
      updateContact(contact.id, { alwaysPayAhead }),
    onSuccess: async (_, alwaysPayAhead) => {
      await afterOwedChanged(queryClient)
      toast.success(
        alwaysPayAhead
          ? `Règlement d’avance activé · ${contact.name}`
          : `Règlement d’avance arrêté · ${contact.name}`,
      )
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  return (
    <div className={ROW}>
      <SettingLine
        icon={HandCoinsIcon}
        color="var(--chart-2)"
        label={<label htmlFor={id}>Régler d’avance</label>}
      >
        <Switch
          id={id}
          checked={ahead.isPending ? ahead.variables : contact.alwaysPayAhead}
          onCheckedChange={(next) => ahead.mutate(next)}
        />
      </SettingLine>
    </div>
  )
}

/**
 * One contact of Réglages › Contacts in a card of their own (#1783, the
 * owner's « Réglages dans la carte », 2026-12-30): their disc and name,
 * which open their editor, then what is set for them, changed where it is
 * read: « Sur Capi », « Ses virements », « Régler d’avance ». A page of
 * settings: never an amount (his words). An archived contact keeps its
 * name alone.
 */
export function ContactCard({
  contact,
  onOpen,
}: {
  contact: ContactDto
  onOpen: (contact: ContactDto) => void
}) {
  const archived = contact.archivedAt !== null
  return (
    <li
      className={cn(
        'card-surface rounded-card @container space-y-0.5 p-1',
        archived && 'opacity-60',
      )}
    >
      <button
        type="button"
        aria-label={`Modifier ${contact.name}`}
        className={cn(ROW_BUTTON, 'flex min-h-16 items-center gap-3 px-2 py-2')}
        onClick={() => onOpen(contact)}
      >
        <ContactAvatar name={contact.name} className="size-11 text-base" />
        <span className="min-w-0 flex-1 truncate text-lg font-semibold">
          {contact.name}
        </span>
        <PencilIcon aria-hidden className="text-muted-foreground size-4" />
      </button>
      {!archived && (
        <>
          <LinkLine contact={contact} />
          <button
            type="button"
            aria-label={`Ses virements, ${contact.name}`}
            className={cn(ROW_BUTTON, ROW)}
            onClick={() => onOpen(contact)}
          >
            <SettingLine
              icon={ArrowDownLeftIcon}
              color="var(--chart-income)"
              label="Ses virements"
            >
              <span className="text-muted-foreground shrink-0 whitespace-nowrap">
                {wordsCount(contact.matchLabels)}
              </span>
              <ChevronRightIcon
                aria-hidden
                // Left out on a narrow phone: the count keeps the room.
                className="text-muted-foreground hidden size-4 shrink-0 @[300px]:block"
              />
            </SettingLine>
          </button>
          <PayAheadLine contact={contact} />
        </>
      )}
    </li>
  )
}
