import { createFileRoute } from '@tanstack/react-router'
import { PageHeader } from '#/components/app-shell'
import { ContactsSettings } from '#/components/owed'

export const Route = createFileRoute('/_app/_settings/settings/contacts')({
  head: () => ({ meta: [{ title: 'Contacts · Capi' }] }),
  component: ContactsRoute,
})

/** Réglages › Contacts (#359): the people money is shared with. */
function ContactsRoute() {
  return (
    <div className="@container space-y-6">
      <PageHeader
        title="Contacts"
        description="Les personnes avec qui vous partagez des dépenses."
      />
      <ContactsSettings />
    </div>
  )
}
