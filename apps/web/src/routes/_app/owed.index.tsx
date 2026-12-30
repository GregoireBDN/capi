import { checkedSearch } from '#/lib/checked-search'
import { createFileRoute } from '@tanstack/react-router'
import { validateOwedSearch, OwedPage } from '#/components/owed'

export const Route = createFileRoute('/_app/owed/')({
  // `?side=owe` of old links: kept valid, one list now (#1070).
  validateSearch: checkedSearch(validateOwedSearch),
  head: () => ({ meta: [{ title: 'Dépenses partagées · Capi' }] }),
  component: OwedPage,
})
