import { Button } from '@capi/ui'
import type { OidcProvider } from '#/api/types.gen'
import { oidcStartUrl } from '#/lib/oidc'
import { OIDC_BRANDS } from './oidc-brands'

/**
 * « Continuer avec Google / Apple » (#896, the owner's « A · Sous Face ID »;
 * Apple #897): each in its own provider's look, as their branding rules
 * ask. A plain link to the API, which sends the browser on to the provider.
 */
export function OidcButton({
  provider,
  disabled,
}: {
  provider: OidcProvider
  disabled?: boolean
}) {
  const { name, Icon, button } = OIDC_BRANDS[provider]
  return (
    <Button asChild size="lg" fullWidth className={button}>
      <a
        href={oidcStartUrl(provider)}
        aria-disabled={disabled}
        className={disabled ? 'pointer-events-none opacity-50' : undefined}
      >
        <Icon className="size-[1.1em]" />
        Continuer avec {name}
      </a>
    </Button>
  )
}
