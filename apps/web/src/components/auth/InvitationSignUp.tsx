import { askForLink, signUpTrouble } from '@capi/shared/sign-up-refusal'
import type { SignUpTrouble } from '@capi/shared/sign-up-refusal'
import { Button, Spinner } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import { MailIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { invitationSignUpControllerPreview } from '#/api'
import type { InvitationPreviewDto } from '#/api/types.gen'
import { rateLimitMessage } from '#/lib/api-errors'
import { isOffline } from '#/lib/network-error'
import { ROUTES } from '#/lib/routes'
import { AuthFooter, AuthFrame, AuthPanel } from './AuthFrame'
import { forgetInvitationCode, readInvitationCode } from './invitation-link'
import { InvitationSignUpCard } from './InvitationSignUpCard'
import { SharedInvitation } from './SharedInvitation'
import { SignUpTroubleCard } from './SignUpTroubleCard'
import { TesterStep } from './TesterStep'

type State =
  | { status: 'loading' }
  | { status: 'invalid'; message?: string }
  | { status: 'trouble'; trouble: SignUpTrouble }
  | { status: 'ready'; code: string; invitation: InvitationPreviewDto }

/**
 * The invited friend's page (#546). An emailed invitation opens on the card
 * that makes the account; a link the owner shares (#1693) opens on a page
 * with the friend's first name, then the same card. A tester first reads
 * what is counted (`TesterStep`). Without a valid code it says sign-up is by invitation only.
 */
export function InvitationSignUp() {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [step, setStep] = useState<'hello' | 'tester' | 'account'>('hello')

  useEffect(() => {
    const code = readInvitationCode()
    if (!code) {
      setState({ status: 'invalid' })
      return
    }
    invitationSignUpControllerPreview({ body: { code }, throwOnError: false })
      .then((res) => {
        if (res.data) {
          setState({ status: 'ready', code, invitation: res.data })
        } else {
          // Kept when Capi gave no answer: « Réessayer » reads it again.
          if (res.response?.status === 400) forgetInvitationCode()
          setState(unread(res.response))
        }
      })
      .catch(() => setState(unread(undefined)))
  }, [])

  if (state.status === 'loading') {
    return (
      <AuthFrame>
        <AuthPanel>
          <div className="flex justify-center py-2">
            <Spinner />
          </div>
        </AuthPanel>
      </AuthFrame>
    )
  }

  if (state.status === 'invalid')
    return <InvitationOnly message={state.message} />

  if (state.status === 'trouble')
    return (
      <AuthFrame>
        <AuthPanel>
          <SignUpTroubleCard
            trouble={state.trouble}
            onRetry={() => window.location.reload()}
          >
            {state.trouble === 'link' && (
              <AuthFooter>{askForLink()}</AuthFooter>
            )}
          </SignUpTroubleCard>
        </AuthPanel>
      </AuthFrame>
    )

  const { code, invitation } = state
  if (invitation.email === null && step === 'hello')
    return (
      <SharedInvitation
        invitation={invitation}
        onCreate={() => setStep('tester')}
      />
    )
  if (invitation.tester && step !== 'account')
    return <TesterStep onNext={() => setStep('account')} />
  return <InvitationSignUpCard code={code} invitation={invitation} />
}

/** Why an invitation could not be read (#1922). */
function unread(response: Response | undefined): State {
  const trouble = signUpTrouble(response?.status ?? 0, {
    ownEmail: false,
    offline: isOffline(),
  })
  return trouble
    ? { status: 'trouble', trouble }
    : { status: 'invalid', message: rateLimitMessage(response) }
}

/** No code at all. */
function InvitationOnly({ message }: { message?: string }) {
  return (
    <AuthFrame>
      <AuthPanel>
        <span
          aria-hidden
          className="bg-primary/10 text-primary mx-auto grid size-12 place-items-center rounded-full [&_svg]:size-6"
        >
          <MailIcon />
        </span>
        <h1 className="font-heading text-center text-lg font-semibold">
          Sur invitation
        </h1>
        <p className="text-muted-foreground text-center text-sm text-balance">
          {message ?? 'Ouvre le lien reçu pour créer ton compte.'}
        </p>
        <Button asChild size="lg" fullWidth>
          <Link to={ROUTES.auth}>Se connecter</Link>
        </Button>
      </AuthPanel>
    </AuthFrame>
  )
}
