import { mayTryAgain, SIGN_UP_TROUBLES } from '@capi/shared/sign-up-refusal'
import type { SignUpTrouble } from '@capi/shared/sign-up-refusal'
import { Button } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { ErrorArt } from '#/components/errors'
import { ROUTES } from '#/lib/routes'

/**
 * A sign-up that did not pass, the owner's « Un dessin et un bouton »
 * (2027-01-01, #1922): in place of the form, the drawing of Capi's error
 * screens, what happened, and the way out on the one button.
 */
export function SignUpTroubleCard({
  trouble,
  onRetry,
  busy = false,
  children,
}: {
  trouble: SignUpTrouble
  onRetry: () => void
  busy?: boolean
  /** Quiet, under the button: the other way out. */
  children?: ReactNode
}) {
  const { title, action } = SIGN_UP_TROUBLES[trouble]
  return (
    <div role="alert" className="flex flex-col items-center gap-3 text-center">
      <ErrorArt kind={trouble === 'email' ? 'link' : trouble} />
      <h2 className="font-heading text-lg font-semibold tracking-tight text-balance">
        {title}
      </h2>
      {mayTryAgain(trouble) ? (
        <Button
          type="button"
          size="lg"
          fullWidth
          loading={busy}
          onClick={onRetry}
        >
          {action}
        </Button>
      ) : (
        <Button asChild size="lg" fullWidth>
          <Link to={ROUTES.auth}>{action}</Link>
        </Button>
      )}
      {children}
    </div>
  )
}
