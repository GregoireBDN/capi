import { createFileRoute } from '@tanstack/react-router'
import { AutoCapturePage } from '#/components/capture'

export const Route = createFileRoute('/_app/_settings/settings/capture')({
  head: () => ({ meta: [{ title: 'Saisie automatique · Capi' }] }),
  component: AutoCapturePage,
})
