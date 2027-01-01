import { createFileRoute } from '@tanstack/react-router'
import { UsualSharePage } from '#/components/usual-share'
import { checkedSearch } from '#/lib/checked-search'

interface UsualShareSearch {
  /** Opened from their page in « Remboursements »: back to it. */
  from?: 'owed'
}

// Its own constant: inside the route's options the page's types are lost.
const validateSearch = checkedSearch(
  (search: Record<string, unknown>): UsualShareSearch =>
    search.from === 'owed' ? { from: 'owed' } : {},
)

export const Route = createFileRoute(
  '/_app/_settings/settings/contacts_/$contactId',
)({
  validateSearch,
  head: () => ({ meta: [{ title: 'Partage habituel · Capi' }] }),
  component: UsualShareRoute,
})

/** Réglages › Contacts › someone's « Partage habituel » (#1879). */
function UsualShareRoute() {
  const { contactId } = Route.useParams()
  const { from } = Route.useSearch()
  return (
    <UsualSharePage
      key={contactId}
      contactId={contactId}
      fromOwed={from === 'owed'}
    />
  )
}
