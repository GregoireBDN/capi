import { createFileRoute } from '@tanstack/react-router'
import { useFileDocuments } from '#/components/filing'
import { ImportAccountPage } from '#/components/import'

export const Route = createFileRoute('/_app/import/account/$accountId')({
  head: () => ({ meta: [{ title: 'Relevés du compte · Capi' }] }),
  component: ImportAccountRoute,
})

function ImportAccountRoute() {
  const { accountId } = Route.useParams()
  const onDocuments = useFileDocuments()
  return (
    <ImportAccountPage
      key={accountId}
      accountId={accountId}
      onDocuments={onDocuments}
    />
  )
}
