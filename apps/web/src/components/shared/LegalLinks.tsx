import { ROUTES } from '#/lib/routes'

const LINK = 'hover:text-foreground touch-hitbox relative underline-offset-2'

/**
 * The two public pages (#571) under a signed-out card. With `consent`, the
 * sentence that creating an account accepts them (sign-up). Plain links:
 * the sign-in card is also rendered outside a router (its tests).
 */
export function LegalLinks({ consent = false }: { consent?: boolean }) {
  const terms = (
    <a href={ROUTES.terms} className={`${LINK} underline`}>
      conditions
    </a>
  )
  const privacy = (
    <a href={ROUTES.privacyPolicy} className={`${LINK} underline`}>
      politique de confidentialité
    </a>
  )
  if (consent)
    return (
      <p className="text-muted-foreground mt-2 text-center text-xs text-pretty">
        En créant votre compte, vous acceptez les {terms} et la {privacy}.
      </p>
    )
  return (
    <nav className="text-muted-foreground mt-2 flex justify-center gap-5 text-xs">
      <a href={ROUTES.privacyPolicy} className={LINK}>
        Confidentialité
      </a>
      <a href={ROUTES.terms} className={LINK}>
        Conditions
      </a>
    </nav>
  )
}
