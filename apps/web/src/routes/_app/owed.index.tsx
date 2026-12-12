import { createFileRoute } from '@tanstack/react-router'
import { validateOwedSearch, OwedPage } from '#/components/owed'

export const Route = createFileRoute('/_app/owed/')({
  // `?side=owe` of old links: kept valid, one list now (#1042).
  validateSearch: validateOwedSearch,
  head: () => ({ meta: [{ title: 'Dépenses partagées · Capi' }] }),
  component: OwedPage,
})
