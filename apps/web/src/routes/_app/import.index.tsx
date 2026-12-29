import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { addDocuments, WaitingDocuments } from '#/components/filing'
import { ImportPage } from '#/components/import'
import { ROUTES } from '#/lib/routes'

interface ImportSearch {
  /** Account preselected in the upload form (from an account page). */
  account?: string
  /** The bank just connected, whose panel opens (`/import/bank`, #1314). */
  bank?: string
}

function id(key: keyof ImportSearch, search: Record<string, unknown>) {
  const value = search[key]
  return typeof value === 'string' && value !== '' ? { [key]: value } : {}
}

export const Route = createFileRoute('/_app/import/')({
  validateSearch: (search: Record<string, unknown>): ImportSearch => ({
    ...id('account', search),
    ...id('bank', search),
  }),
  head: () => ({ meta: [{ title: 'Relevés · Capi' }] }),
  component: ImportRoute,
})

function ImportRoute() {
  const { account, bank } = Route.useSearch()
  const navigate = useNavigate()
  return (
    <ImportPage
      accountId={account}
      bankId={bank}
      waiting={<WaitingDocuments />}
      onDocuments={(files, picked) => {
        const stage = addDocuments(files, picked)
        const to =
          stage === 'list' ? ROUTES.importDocuments : ROUTES.importFiling
        void navigate({ to })
      }}
    />
  )
}
