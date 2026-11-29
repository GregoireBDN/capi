import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useEffect } from 'react'
import { forcedInThisTab } from '#/lib/pwa/install-allowed'
import { ROUTES } from '#/lib/routes'

/**
 * `/installer`: shows the install prompt in this tab wherever it is otherwise
 * off (a PR preview, a local server), to test it (#539). Kept for the tab
 * before going to the dashboard, so the sign-in page in between does not
 * lose it the way it loses a `?installer` query.
 */
export const Route = createFileRoute('/installer')({
  component: Installer,
})

function Installer() {
  const navigate = useNavigate()
  useEffect(() => {
    forcedInThisTab('?installer')
    void navigate({ to: ROUTES.dashboard, replace: true })
  }, [navigate])
  return null
}
