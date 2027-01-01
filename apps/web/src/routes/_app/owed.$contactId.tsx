import { checkedSearch } from '#/lib/checked-search'
import { createFileRoute } from '@tanstack/react-router'
import { ContactOwedPage } from '#/components/owed/ContactOwedPage'
import { validateContactSearch } from '#/components/owed'
import { SharedMarks } from '#/components/usual-share'

export const Route = createFileRoute('/_app/owed/$contactId')({
  // `?side=owe` of old links: kept valid, one list now (#1070).
  validateSearch: checkedSearch(validateContactSearch),
  head: () => ({ meta: [{ title: 'Remboursements · Capi' }] }),
  component: ContactRoute,
})

function ContactRoute() {
  const { contactId } = Route.useParams()
  const { month } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <ContactOwedPage
      contactId={contactId}
      askedMonth={month}
      sharedMarks={<SharedMarks contactId={contactId} />}
      onAskedClosed={() =>
        void navigate({ search: {}, replace: true, resetScroll: false })
      }
    />
  )
}
