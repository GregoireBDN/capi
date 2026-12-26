import { createFileRoute } from '@tanstack/react-router'
import { ImportAccountPage } from '#/components/import'

export const Route = createFileRoute('/_app/import/account/$accountId')({
  head: () => ({ meta: [{ title: 'Relevés du compte · Capi' }] }),
  component: ImportAccountRoute,
})

function ImportAccountRoute() {
  const { accountId } = Route.useParams()
  return <ImportAccountPage key={accountId} accountId={accountId} />
}
