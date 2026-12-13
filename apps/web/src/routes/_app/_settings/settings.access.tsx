import { createFileRoute, redirect } from '@tanstack/react-router'
import { ROUTES } from '#/lib/routes'

/**
 * The former « Claude et accès » (#329): its page is « Assistants » since
 * #1054, out of Réglages; old links and notifications land there.
 */
export const Route = createFileRoute('/_app/_settings/settings/access')({
  beforeLoad: () => {
    throw redirect({ to: ROUTES.assistants, replace: true })
  },
})
