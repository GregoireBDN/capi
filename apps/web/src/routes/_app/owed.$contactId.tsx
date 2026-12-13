import { createFileRoute } from '@tanstack/react-router'
import { ContactOwedPage } from '#/components/owed/ContactOwedPage'
import { validateOwedSearch } from '#/components/owed'

export const Route = createFileRoute('/_app/owed/$contactId')({
  // `?side=owe` of old links: kept valid, one list now (#1070).
  validateSearch: validateOwedSearch,
  head: () => ({ meta: [{ title: 'Dépenses partagées · Capi' }] }),
  component: ContactRoute,
})

function ContactRoute() {
  const { contactId } = Route.useParams()
  return <ContactOwedPage contactId={contactId} />
}
