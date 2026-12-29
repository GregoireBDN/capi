import { createFileRoute } from '@tanstack/react-router'
import { BlocksPage } from '../../pages/BlocksPage'

export const Route = createFileRoute('/_admin/blocks')({
  head: () => ({ meta: [{ title: 'Blocages · Capi Admin' }] }),
  component: BlocksPage,
})
