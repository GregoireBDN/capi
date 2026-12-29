import { createFileRoute } from '@tanstack/react-router'
import { DocumentsPage } from '#/components/filing'

export const Route = createFileRoute('/_app/import/documents')({
  head: () => ({ meta: [{ title: 'Documents importés · Capi' }] }),
  component: DocumentsPage,
})
