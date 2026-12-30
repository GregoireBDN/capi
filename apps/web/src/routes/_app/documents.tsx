import { checkedSearch } from '#/lib/checked-search'
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { DocumentsPage } from '#/components/documents/DocumentsPage'
import { useAuth } from '#/lib/auth-context'

/** `?document=<id>`: opened once the vault is (#1713). */
const searchSchema = z.object({
  document: z.uuid().optional().catch(undefined),
})

export const Route = createFileRoute('/_app/documents')({
  validateSearch: checkedSearch(
    (search: Record<string, unknown>): { document?: string } => {
      const { document } = searchSchema.parse(search)
      return document ? { document } : {}
    },
  ),
  head: () => ({ meta: [{ title: 'Documents · Capi' }] }),
  component: DocumentsRoute,
})

/** « Documents » (#789): the vault of PDFs, encrypted with the user's key. */
function DocumentsRoute() {
  const { user: guardUser } = Route.useRouteContext()
  const { user } = useAuth()
  const { document } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <DocumentsPage
      email={(user ?? guardUser).email}
      asked={document}
      onAskedClosed={() =>
        void navigate({ search: {}, replace: true, resetScroll: false })
      }
    />
  )
}
