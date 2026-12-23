import { ConfirmDialog, cn } from '@capi/ui'
import { LoaderCircleIcon, LogOutIcon } from 'lucide-react'
import { useState } from 'react'
import { useSignOut } from '#/lib/use-sign-out'
import { SettingsIcon } from './SettingsList'

function SpinnerIcon() {
  return <LoaderCircleIcon className="animate-spin" />
}

/**
 * « Se déconnecter » on the phone's Réglages (#714), « Se déconnecter ? »
 * first since the row sits under the thumb. The computer signs out from
 * the header's account menu.
 */
export function PhoneSignOut() {
  const signOut = useSignOut()
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)

  // The browser may hold the logout response while it clears its cache
  // (`Clear-Site-Data`): the row shows a spinner meanwhile.
  async function runSignOut() {
    // Closed first: what waits to be sent may be asked about (#1294).
    setConfirming(false)
    setPending(true)
    try {
      await signOut()
    } finally {
      setPending(false)
    }
  }

  return (
    <li className="md:hidden">
      <button
        type="button"
        disabled={pending}
        aria-busy={pending || undefined}
        onClick={() => setConfirming(true)}
        className={cn(
          'flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left text-sm font-medium',
          'hover:bg-glass-fill focus-visible:bg-glass-fill focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px] focus-visible:ring-inset',
          'transition-colors disabled:opacity-60',
        )}
      >
        <SettingsIcon icon={pending ? SpinnerIcon : LogOutIcon} tone="muted" />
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
    </li>
  )
}
