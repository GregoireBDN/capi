import { createFileRoute } from '@tanstack/react-router'
import { checkedSearch } from '#/lib/checked-search'
import { NewMessagePage } from '../../messages/NewMessagePage'
import { MESSAGE_STEPS } from '../../paths'
import type { MessageSearch } from '../../paths'

export const Route = createFileRoute('/_admin/messages/new')({
  head: () => ({ meta: [{ title: 'Nouveau message · Capi Admin' }] }),
  validateSearch: checkedSearch(
    ({ step }: Record<string, unknown>): MessageSearch => {
      const known = MESSAGE_STEPS.find((one) => one === step)
      return known ? { step: known } : {}
    },
  ),
  component: NewMessageRoute,
})

/** The question asked is in the address: the way back goes one back. */
function NewMessageRoute() {
  const { step = 'what' } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <NewMessagePage
      step={step}
      onStep={(next) =>
        // The router's types know Capi's own pages only (`AdminLink`).
        void navigate({ search: { step: next } as never })
      }
    />
  )
}
