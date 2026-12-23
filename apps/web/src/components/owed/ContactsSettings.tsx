import { useRegisterPageAction } from '#/components/app-shell'
import {
  Button,
  Card,
  CardContent,
  EmptyState,
  ItemList,
  ItemListGroup,
  ItemListRow,
  Sheet,
  SheetContent,
  SheetTitle,
  Skeleton,
  useIsMobile,
} from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { UserPlusIcon, UsersIcon } from 'lucide-react'
import { useState } from 'react'
import type { ContactDto } from '#/api/types.gen'
import {
  editorSide,
  FORM_SHEET_SCREEN,
  FORM_SHEET_SIDE,
} from '#/components/sheets'
import { formatCents } from '@capi/shared/money'
import { ContactAvatar } from './ContactAvatar'
import { ContactForm } from './ContactForm'
import { contactsQuery } from './queries'

/**
 * Réglages › Contacts (#359): the people money is shared with, created on
 * the fly where a share is entered. Each opens an editor: the name, the
 * words of their bank labels (to suggest their repayments), the usual day
 * their repayments arrive, archive; « Supprimer » only for one never used.
 */
export function ContactsSettings() {
  const contacts = useQuery(contactsQuery(true))
  const [editing, setEditing] = useState<ContactDto | 'new' | null>(null)
  // In the page's « ⋮ » inside the shell (#386).
  const inMenu = useRegisterPageAction({
    label: 'Ajouter un contact',
    icon: <UserPlusIcon />,
    primary: true,
    onSelect: () => setEditing('new'),
  })

  if (contacts.isPending) return <Skeleton className="h-40 w-full rounded-xl" />
  const list = contacts.data ?? []
  const active = list.filter((c) => !c.archivedAt)
  const archived = list.filter((c) => c.archivedAt)
  return (
    <div className="space-y-4">
      {list.length === 0 ? (
        <EmptyState icon={<UsersIcon />} title="Pas encore de contact" />
      ) : (
        <Card size="sm">
          <CardContent>
            <ItemList>
              <ItemListGroup>
                {active.map((contact) => (
                  <ContactRow
                    key={contact.id}
                    contact={contact}
                    onOpen={setEditing}
                  />
                ))}
              </ItemListGroup>
              {archived.length > 0 && (
                <ItemListGroup title="Archivés">
                  {archived.map((contact) => (
                    <ContactRow
                      key={contact.id}
                      contact={contact}
                      onOpen={setEditing}
                    />
                  ))}
                </ItemListGroup>
              )}
            </ItemList>
          </CardContent>
        </Card>
      )}
      {!inMenu && (
        <Button
          type="button"
          variant="secondary"
          className="w-full"
          onClick={() => setEditing('new')}
        >
          Ajouter un contact
        </Button>
      )}
      <ContactEditor editing={editing} onClose={() => setEditing(null)} />
    </div>
  )
}

function ContactRow({
  contact,
  onOpen,
}: {
  contact: ContactDto
  onOpen: (contact: ContactDto) => void
}) {
  const owed = [
    contact.owedToMeCents > 0
      ? `vous doit ${formatCents(contact.owedToMeCents)}`
      : null,
    contact.iOweCents > 0
      ? `vous lui devez ${formatCents(contact.iOweCents)}`
      : null,
  ].filter(Boolean)
  return (
    <ItemListRow
      asChild
      icon={<ContactAvatar name={contact.name} />}
      iconClassName="bg-transparent"
      title={contact.name}
      subtitle={
        owed.join(' · ') ||
        (contact.matchLabels.length > 0
          ? `Libellés : ${contact.matchLabels.join(', ')}`
          : 'Tout réglé')
      }
    >
      <button
        type="button"
        className="w-full text-left"
        onClick={() => onOpen(contact)}
      />
    </ItemListRow>
  )
}

function ContactEditor({
  editing,
  onClose,
}: {
  editing: ContactDto | 'new' | null
  onClose: () => void
}) {
  const isMobile = useIsMobile()
  return (
    <Sheet open={editing !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side={editorSide(isMobile)}
        className={isMobile ? FORM_SHEET_SCREEN : FORM_SHEET_SIDE}
      >
        {editing === null && (
          <SheetTitle className="sr-only">Contact</SheetTitle>
        )}
        {editing !== null && (
          <ContactForm
            key={editing === 'new' ? 'new' : editing.id}
            contact={editing === 'new' ? null : editing}
            onDone={onClose}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}
