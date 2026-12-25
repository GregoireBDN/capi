import { createFileRoute } from '@tanstack/react-router'
import { ImportReviewPage } from '#/components/import'

export const Route = createFileRoute('/_app/import/$importId')({
  head: () => ({ meta: [{ title: 'Relevé à valider · Capi' }] }),
  component: ImportReviewRoute,
})

function ImportReviewRoute() {
  const { importId } = Route.useParams()
  return <ImportReviewPage key={importId} importId={importId} />
}
