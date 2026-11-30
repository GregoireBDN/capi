import { createFileRoute } from '@tanstack/react-router'
import { useEffect } from 'react'
import { Button } from '@capi/ui'
import { forcedInThisTab } from '#/lib/pwa/install-allowed'
import { setAlwaysOpen, setNeverAsk } from '#/lib/pwa/install-choices'
import { ROUTES } from '#/lib/routes'

/**
 * `/installer`: shows the install prompt in this tab wherever it is otherwise
 * off (a PR preview, a local server), to test it (#539). Kept for the tab
 * before going to the dashboard, so the sign-in page in between does not
 * lose it the way it loses a `?installer` query. A full page load (not a
 * client-side navigation), and a button in case scripts are slow. Starts the
 * test afresh: forgets « Ne plus me demander », « C'est fait » and « Toujours
 * ouvrir dans l'app » saved in this browser.
 */
export const Route = createFileRoute('/installer')({
  component: Installer,
})

function startTest() {
  forcedInThisTab('?installer')
  setNeverAsk(false)
  setAlwaysOpen(false)
}

function Installer() {
  useEffect(() => {
    startTest()
    window.location.replace(ROUTES.dashboard)
  }, [])
  return (
    <main className="grid flex-1 place-items-center p-6">
      <Button asChild size="lg" className="rounded-xl">
        <a href={ROUTES.dashboard} onClick={startTest}>
          Continuer
        </a>
      </Button>
    </main>
  )
}
