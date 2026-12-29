import { Button, ConfirmDialog, Spinner } from '@capi/ui'
import { LogOutIcon } from 'lucide-react'
import { useState } from 'react'
import { useSignOut } from '#/lib/use-sign-out'

/**
 * « Se déconnecter » on the phone's Réglages (#714), the app's red key
 * (#1543), « Se déconnecter ? » first since it sits under the thumb. The computer signs out from
 * the header's account menu.
 */
export function PhoneSignOut() {
  const signOut = useSignOut()
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)

  // The browser may hold the logout response while it clears its cache
  // (`Clear-Site-Data`): the key shows a spinner meanwhile.
  async function runSignOut() {
    setPending(true)
    try {
      await signOut()
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="md:hidden">
      <Button
        type="button"
        variant="danger"
        outline
        size="lg"
        fullWidth
        disabled={pending}
        aria-busy={pending || undefined}
        onClick={() => setConfirming(true)}
      >
        {pending ? <Spinner /> : <LogOutIcon />}
        Se déconnecter
      </Button>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        onConfirm={runSignOut}
        loading={pending}
        title="Se déconnecter ?"
        description="Vous devrez vous reconnecter pour revoir vos comptes."
        confirmLabel="Se déconnecter"
      />
    </div>
  )
}
