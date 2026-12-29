import { createFileRoute } from '@tanstack/react-router'
import { TimePage } from '../../pages/TimePage'

export const Route = createFileRoute('/_admin/dashboard/time')({
  head: () => ({ meta: [{ title: 'Temps passé · Capi Admin' }] }),
  component: TimePage,
})
