import { createFileRoute } from '@tanstack/react-router'
import { UsualSharePage } from '#/components/usual-share'

export const Route = createFileRoute(
  '/_app/_settings/settings/contacts_/$contactId',
)({
  head: () => ({ meta: [{ title: 'Partage habituel · Capi' }] }),
  component: UsualShareRoute,
})

/** Réglages › Contacts › someone's « Partage habituel » (#1879). */
function UsualShareRoute() {
  const { contactId } = Route.useParams()
  return <UsualSharePage key={contactId} contactId={contactId} />
}
