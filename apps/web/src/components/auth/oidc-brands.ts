import type { ComponentType, SVGProps } from 'react'
import type { OidcProvider } from '#/api/types.gen'
import { AppleIcon } from './AppleIcon'
import { GoogleIcon } from './GoogleIcon'
import { MicrosoftIcon } from './MicrosoftIcon'

/**
 * How each outside account looks (#896, #897): its name, its logo and its
 * button, in the colours its own sign-in guidelines ask for. The order is
 * the order of the buttons on /auth and of the rows in Réglages › Sécurité.
 */
export const OIDC_BRANDS: Record<
  OidcProvider,
  {
    name: string
    Icon: ComponentType<SVGProps<SVGSVGElement>>
    /** The full-width button on /auth. */
    button: string
  }
> = {
  // Google: white with the four-colour G, near-black in dark mode.
  google: {
    name: 'Google',
    Icon: GoogleIcon,
    button:
      'border-0 bg-white text-[#1f1f1f] shadow-sm hover:bg-white/90 dark:bg-[#131314] dark:text-[#e3e3e3] dark:hover:bg-[#131314]/90',
  },
  // Apple: black on a light page, white on a dark one, the logo in the text colour.
  apple: {
    name: 'Apple',
    Icon: AppleIcon,
    button:
      'border-0 bg-black text-white shadow-sm hover:bg-black/85 dark:bg-white dark:text-black dark:hover:bg-white/90',
  },
  // Microsoft: white (#fff, text #5e5e5e) or dark (#2f2f2f, text white).
  microsoft: {
    name: 'Microsoft',
    Icon: MicrosoftIcon,
    button:
      'border-0 bg-white text-[#5e5e5e] shadow-sm hover:bg-white/90 dark:bg-[#2f2f2f] dark:text-white dark:hover:bg-[#2f2f2f]/90',
  },
}

/** The providers in the brands' order, those this server has only. */
export function orderedProviders(
  enabled: readonly OidcProvider[],
): OidcProvider[] {
  return (Object.keys(OIDC_BRANDS) as OidcProvider[]).filter((id) =>
    enabled.includes(id),
  )
}

export function isOidcProvider(value: unknown): value is OidcProvider {
  return typeof value === 'string' && Object.hasOwn(OIDC_BRANDS, value)
}
