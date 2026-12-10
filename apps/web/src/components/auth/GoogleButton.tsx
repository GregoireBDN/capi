import { Button } from '@capi/ui'
import { oidcStartUrl } from '#/lib/oidc'
import { GoogleIcon } from './GoogleIcon'

/**
 * « Continuer avec Google » (#896, the owner's « A · Sous Face ID »): Google's
 * own look for its button (white, or near-black in dark mode, with the
 * four-colour G), as its branding rules ask. A plain link to the API, which
 * sends the browser on to Google.
 */
export function GoogleButton({ disabled }: { disabled?: boolean }) {
  return (
    <Button
      asChild
      size="lg"
      fullWidth
      className="border-0 bg-white text-[#1f1f1f] shadow-sm hover:bg-white/90 dark:bg-[#131314] dark:text-[#e3e3e3] dark:hover:bg-[#131314]/90"
    >
      <a
        href={oidcStartUrl('google')}
        aria-disabled={disabled}
        className={disabled ? 'pointer-events-none opacity-50' : undefined}
      >
        <GoogleIcon className="size-[1.1em]" />
        Continuer avec Google
      </a>
    </Button>
  )
}
