import { createFileRoute } from '@tanstack/react-router'
import { ImportReviewPage } from '#/components/import'

interface ImportReviewSearch {
  /** The comparison with the account's new source was read (#1526). */
  compared?: true
}

export const Route = createFileRoute('/_app/import/$importId')({
  validateSearch: ({
    compared,
  }: Record<string, unknown>): ImportReviewSearch =>
    compared === true ? { compared } : {},
  head: () => ({ meta: [{ title: 'Relevé à valider · Capi' }] }),
  component: ImportReviewRoute,
})

function ImportReviewRoute() {
  const { importId } = Route.useParams()
  const { compared } = Route.useSearch()
  return (
    <ImportReviewPage key={importId} importId={importId} compared={compared} />
  )
}
