import { createFileRoute } from '@tanstack/react-router'
import { SyncSummaryPage } from '#/components/import'

export const Route = createFileRoute('/_app/import/summary')({
  head: () => ({ meta: [{ title: 'Import · Capi' }] }),
  component: SyncSummaryPage,
})
