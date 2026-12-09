import type { ReactNode } from 'react'
import { KeyRoundIcon } from 'lucide-react'
import { cn } from '@capi/ui'
import type { OidcProvider } from '#/api/types.gen'
import { oidcStartUrl } from '#/lib/oidc'
import { GoogleIcon } from './GoogleIcon'

/**
 * The other ways in under Face ID (#896, « B · Pastilles »): one round key
 * each, its name under it. Google is a plain link to the API, which sends
 * the browser on to Google; the password opens the form.
 */
export function SignInWays({
  providers,
  disabled,
  onPassword,
}: {
  providers: OidcProvider[]
  disabled?: boolean
  onPassword: () => void
}) {
  return (
    <div className="flex justify-center gap-8 pt-1">
      {providers.includes('google') && (
        <Way
          label="Google"
          aria-label="Se connecter avec Google"
          href={oidcStartUrl('google')}
          disabled={disabled}
        >
          <GoogleIcon />
        </Way>
      )}
      <Way label="Mot de passe" onClick={onPassword} disabled={disabled}>
        <KeyRoundIcon />
      </Way>
    </div>
  )
}

function Way({
  label,
  href,
  onClick,
  disabled,
  children,
  ...rest
}: {
  label: string
  href?: string
  onClick?: () => void
  disabled?: boolean
  children: ReactNode
  'aria-label'?: string
}) {
  const inner = (
    <>
      <span className="glass-bar text-foreground grid size-14 place-items-center rounded-full shadow-sm [&_svg]:size-6">
        {children}
      </span>
      <span className="text-muted-foreground text-xs">{label}</span>
    </>
  )
  const className = cn(
    'flex flex-col items-center gap-1.5 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring',
    disabled && 'pointer-events-none opacity-50',
  )
  return href ? (
    <a href={href} className={className} aria-label={rest['aria-label']} aria-disabled={disabled}>
      {inner}
    </a>
  ) : (
    <button type="button" className={className} onClick={onClick} disabled={disabled}>
      {inner}
    </button>
  )
}
