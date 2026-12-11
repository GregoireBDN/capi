import { createFileRoute } from '@tanstack/react-router'
import { ReservesPage } from '#/components/reserves/ReservesPage'

/** Réserves (#996): the savings plan, its own Menu entry. */
export const Route = createFileRoute('/_app/reserves')({
  head: () => ({ meta: [{ title: 'Réserves · Capi' }] }),
  component: ReservesPage,
})
