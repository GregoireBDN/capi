import { createFileRoute } from '@tanstack/react-router'
import { DocumentsPage } from '#/components/documents/DocumentsPage'
import { useAuth } from '#/lib/auth-context'

export const Route = createFileRoute('/_app/documents')({
  head: () => ({ meta: [{ title: 'Documents · Capi' }] }),
  component: DocumentsRoute,
})

/** « Documents » (#789): the vault of PDFs, encrypted with the user's key. */
function DocumentsRoute() {
  const { user: guardUser } = Route.useRouteContext()
  const { user } = useAuth()
  return <DocumentsPage email={(user ?? guardUser).email} />
}
