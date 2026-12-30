import { checkedSearch } from '#/lib/checked-search'
import { createFileRoute } from '@tanstack/react-router'
import { TestersPage } from '../../pages/TestersPage'
import type { TestersSearch } from '../../paths'

export const Route = createFileRoute('/_admin/testers')({
  head: () => ({ meta: [{ title: 'Testeurs · Capi Admin' }] }),
  validateSearch: checkedSearch(
    ({ tester }: Record<string, unknown>): TestersSearch =>
      typeof tester === 'string' ? { tester } : {},
  ),
  component: TestersRoute,
})

/** Whose panel is open is in the address: the column opens it from any page. */
function TestersRoute() {
  const { tester = null } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <TestersPage
      openId={tester}
      onOpen={(id) =>
        void navigate({
          // The router's types know Capi's own pages only (`AdminLink`).
          search: (id ? { tester: id } : {}) as never,
          replace: true,
          resetScroll: false,
        })
      }
    />
  )
}
