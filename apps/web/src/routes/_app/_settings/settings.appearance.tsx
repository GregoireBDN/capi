import { createFileRoute, redirect } from '@tanstack/react-router'
import { ROUTES } from '#/lib/routes'

/** The theme is in Compte (#1858): old links and bookmarks land there. */
export const Route = createFileRoute('/_app/_settings/settings/appearance')({
  beforeLoad: () => {
    throw redirect({
      to: ROUTES.settingsAccount,
      replace: true,
      statusCode: 301,
    })
  },
})
