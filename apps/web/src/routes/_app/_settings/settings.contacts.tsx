import { createFileRoute } from '@tanstack/react-router'
import { ContactsSettings } from '#/components/owed'
import { SharedMarks } from '#/components/usual-share'

export const Route = createFileRoute('/_app/_settings/settings/contacts')({
  head: () => ({ meta: [{ title: 'Contacts · Capi' }] }),
  component: ContactsRoute,
})

/** Réglages › Contacts (#359): the people money is shared with. */
function ContactsRoute() {
  return <ContactsSettings SharedMarks={SharedMarks} />
}
