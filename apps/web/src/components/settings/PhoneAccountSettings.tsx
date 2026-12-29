import { ConfirmDialog, Spinner } from '@capi/ui'
import { useState } from 'react'
import { useSignOut } from '#/lib/use-sign-out'

/**
 * « Se déconnecter » on the phone's Réglages (#714). The computer signs out
 * from the header's account menu.
 */
export function PhoneSignOut() {
  return (
    <div className="md:hidden">
      <SignOutRow />
    </div>
  )
}

/**
 * « Se déconnecter », a block of its own, last (#1643); « Se déconnecter ? »
 * first since it sits under the thumb.
 */
export function SignOutRow() {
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
    <>
      <button
        type="button"
        disabled={pending}
        aria-busy={pending || undefined}
        onClick={() => setConfirming(true)}
        className="card-surface rounded-card text-destructive focus-visible:ring-ring/50 flex min-h-[54px] w-full items-center justify-center gap-2 text-sm font-semibold outline-none focus-visible:ring-3 disabled:opacity-60"
      >
        {pending && <Spinner />}
        Se déconnecter
      </button>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        onConfirm={runSignOut}
        loading={pending}
        title="Se déconnecter ?"
        description="Vous devrez vous reconnecter pour revoir vos comptes."
        confirmLabel="Se déconnecter"
      />
    </>
  )
}
