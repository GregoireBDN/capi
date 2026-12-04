import { ConfirmDialog, cn } from '@capi/ui'
import { LoaderCircleIcon, LogOutIcon, SunMoonIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { useSignOut } from '#/lib/use-sign-out'
import { SettingsIcon } from './SettingsList'
import { ThemeChoice } from './ThemeChoice'

/**
 * « Apparence » on the phone's Réglages (#714): the theme the computer
 * finds in the header's account menu (`AccountMenu`), which phones no
 * longer show. The three segments under their name, applied at once.
 */
export function PhoneThemeSettings() {
  const labelId = useId()
  return (
    <section
      aria-labelledby={labelId}
      className="glass-card rounded-card space-y-3 p-3 md:hidden"
    >
      <div className="flex items-center gap-3 text-sm">
        <SettingsIcon icon={SunMoonIcon} tone="info" />
        <h2 id={labelId} className="font-medium">
          Apparence
        </h2>
      </div>
      <ThemeChoice labelledBy={labelId} />
    </section>
  )
}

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
    setPending(true)
    try {
      await signOut()
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="glass-card rounded-card overflow-hidden py-1 md:hidden">
      <button
        type="button"
        disabled={pending}
        aria-busy={pending || undefined}
        onClick={() => setConfirming(true)}
        className={cn(
          'flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left text-sm font-medium',
          'hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px] focus-visible:ring-inset',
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
    </div>
  )
}
