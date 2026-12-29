import { createFileRoute } from '@tanstack/react-router'
import { FilingPage } from '#/components/filing'

export const Route = createFileRoute('/_app/import/filing')({
  head: () => ({ meta: [{ title: 'Ranger · Capi' }] }),
  component: FilingPage,
})
