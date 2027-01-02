import { PageHeader } from '#/components/app-shell'
import { EmptyState, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { UsersIcon } from 'lucide-react'
import { useState } from 'react'
import type { ComponentType } from 'react'
import type { ContactDto } from '#/api/types.gen'
import { SectionTitle } from '#/components/shared'
import { ContactCard } from './ContactCard'
import { ContactEditor } from './ContactEditor'
import { contactsQuery } from './queries'

/**
 * Réglages › Contacts (#359): the people money is shared with, created on
 * the fly where a share is entered, a card each (#1783), the archived ones
 * under their title. Each opens an editor: the photo, the name, the words
 * of their transfers (to suggest their repayments), archive; « Supprimer »
 * only for one never used.
 */
export function ContactsSettings({
  SharedMarks,
}: {
  /** What is shared with one of them: `usual-share`, which reads this folder. */
  SharedMarks: ComponentType<{ contactId: string }>
}) {
  const contacts = useQuery(contactsQuery(true))
  const [editing, setEditing] = useState<ContactDto | 'new' | null>(null)
  const list = contacts.data ?? []
  const active = list.filter((c) => !c.archivedAt)
  const archived = list.filter((c) => c.archivedAt)
  return (
    <div className="@container space-y-6">
      <PageHeader
        title="Contacts"
        main={{
          label: 'Ajouter un contact',
          onSelect: () => setEditing('new'),
        }}
      />
      {contacts.isPending ? (
        <Skeleton className="h-40 w-full rounded-xl" />
      ) : list.length === 0 ? (
        <EmptyState icon={<UsersIcon />} title="Pas encore de contact" />
      ) : (
        <div className="space-y-2">
          <ul aria-label="Contacts" className="space-y-3">
            {active.map((contact) => (
              <ContactCard
                key={contact.id}
                contact={contact}
                sharedMarks={<SharedMarks contactId={contact.id} />}
                onOpen={setEditing}
              />
            ))}
          </ul>
          {archived.length > 0 && (
            <section aria-labelledby="contacts-archived" className="space-y-1">
              <SectionTitle id="contacts-archived" title="Archivés" />
              <ul className="space-y-3">
                {archived.map((contact) => (
                  <ContactCard
                    key={contact.id}
                    contact={contact}
                    sharedMarks={null}
                    onOpen={setEditing}
                  />
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
      <ContactEditor editing={editing} onClose={() => setEditing(null)} />
    </div>
  )
}
