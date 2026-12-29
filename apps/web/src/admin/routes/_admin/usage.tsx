import { createFileRoute } from '@tanstack/react-router'
import { UsagePage } from '../../pages/UsagePage'

export const Route = createFileRoute('/_admin/usage')({
  head: () => ({ meta: [{ title: 'Usage · Capi Admin' }] }),
  component: UsagePage,
})
