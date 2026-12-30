import { createFileRoute } from '@tanstack/react-router'
import { Button } from '@capi/ui'
import { ErrorScreen } from '#/components/errors'
import { requireUser } from '#/lib/auth-guard'
import { useSignOut } from '#/lib/use-sign-out'

/**
 * Signed in with an account that is not the admin's: which one it takes, and
 * the way to it (the owner met a bare « Accès réservé », 2026-12-29).
 */
export const Route = createFileRoute('/refused')({
  beforeLoad: async () => void (await requireUser()),
  head: () => ({ meta: [{ title: 'Accès réservé · Capi Admin' }] }),
  component: Refused,
})

function Refused() {
  const signOut = useSignOut()
  return (
    <ErrorScreen
      kind="forbidden"
      title="Ici, il faut le compte admin"
      heading="h1"
      action={
        <Button type="button" size="lg" onClick={() => void signOut()}>
          Changer de compte
        </Button>
      }
    />
  )
}
