import { createFileRoute, redirect } from '@tanstack/react-router'
import { ROUTES } from '#/lib/routes'

/**
 * The Prévision page is gone (#1551): the end of the month is asked to the
 * assistant, on the dashboard. Old links, bookmarks and notifications to
 * `/forecast` land there.
 */
export const Route = createFileRoute('/_app/forecast')({
  beforeLoad: () => {
    throw redirect({ to: ROUTES.dashboard, replace: true })
  },
})
