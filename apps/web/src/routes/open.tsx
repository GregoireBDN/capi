import { createFileRoute, redirect } from '@tanstack/react-router'
import { handoffTarget } from '#/lib/pwa/handoff'

/**
 * Where the installed app lands when a browser tab hands over to it (#539):
 * the manifest's `web+capi` protocol handler opens `/open?to=web+capi:<path>`.
 * Only a path of this origin is followed (`handoffTarget`); the page guards
 * itself (signed out: the sign-in page).
 */
export const Route = createFileRoute('/open')({
  validateSearch: (search: Record<string, unknown>) => ({
    to: typeof search['to'] === 'string' ? search['to'] : undefined,
  }),
  beforeLoad: ({ search }) => {
    throw redirect({ href: handoffTarget(search.to) })
  },
})
