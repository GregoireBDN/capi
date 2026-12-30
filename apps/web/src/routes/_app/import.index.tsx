import { checkedSearch } from '#/lib/checked-search'
import { createFileRoute } from '@tanstack/react-router'
import { useFileDocuments, WaitingDocuments } from '#/components/filing'
import { ImportPage } from '#/components/import'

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
  validateSearch: checkedSearch(
    (search: Record<string, unknown>): ImportSearch => ({
      ...id('account', search),
      ...id('bank', search),
    }),
  ),
  head: () => ({ meta: [{ title: 'Relevés · Capi' }] }),
  component: ImportRoute,
})

function ImportRoute() {
  const { account, bank } = Route.useSearch()
  const onDocuments = useFileDocuments()
  return (
    <ImportPage
      accountId={account}
      bankId={bank}
      waiting={<WaitingDocuments />}
      onDocuments={onDocuments}
    />
  )
}
