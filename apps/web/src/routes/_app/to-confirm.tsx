import { createFileRoute } from '@tanstack/react-router'
import { CapturePage } from '#/components/capture'

/** « À confirmer » (#1017): payments captured on the phone, to file. */
export const Route = createFileRoute('/_app/to-confirm')({
  head: () => ({ meta: [{ title: 'À confirmer · Capi' }] }),
  component: CapturePage,
})
