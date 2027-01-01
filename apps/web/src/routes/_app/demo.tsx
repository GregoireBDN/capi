import { createFileRoute } from '@tanstack/react-router'
import { GuidedDemo } from '#/components/guided-demo'

/** « Voir un exemple » (#1913): Capi shown gesture by gesture. */
export const Route = createFileRoute('/_app/demo')({
  head: () => ({ meta: [{ title: 'Exemple · Capi' }] }),
  component: GuidedDemo,
})
