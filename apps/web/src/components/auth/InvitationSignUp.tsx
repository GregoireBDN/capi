import { Button, Spinner } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import { MailIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { invitationSignUpControllerPreview } from '#/api'
import type { InvitationPreviewDto } from '#/api/types.gen'
import { isRateLimited, rateLimitMessage } from '#/lib/api-errors'
import { ROUTES } from '#/lib/routes'
import { AuthFrame, AuthPanel } from './AuthFrame'
import { forgetInvitationCode, readInvitationCode } from './invitation-link'
import { InvitationSignUpCard } from './InvitationSignUpCard'
import { SharedInvitation } from './SharedInvitation'
import { TesterStep } from './TesterStep'

type State =
  | { status: 'loading' }
  | { status: 'invalid'; message?: string }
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
          if (!isRateLimited(res.response)) forgetInvitationCode()
          setState({
            status: 'invalid',
            message: isRateLimited(res.response)
              ? rateLimitMessage(res.response)
              : undefined,
          })
        }
      })
      .catch(() =>
        setState({
          status: 'invalid',
          message: 'Pas de connexion, réessayez',
        }),
      )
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

  const { code, invitation } = state
  if (invitation.email === null && step === 'hello')
    return (
      <SharedInvitation
        invitation={invitation}
        onCreate={() => setStep('tester')}
      />
    )
  if (invitation.tester && step !== 'account')
    return (
      <TesterStep
        name={invitation.name}
        invitedBy={invitation.invitedBy}
        onNext={() => setStep('account')}
      />
    )
  return <InvitationSignUpCard code={code} invitation={invitation} />
}

/** No code, or one that is wrong, used, expired or revoked. */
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
          {message ??
            'Ce lien n’est plus valable. Demandez une nouvelle invitation à la personne qui vous l’a envoyée.'}
        </p>
        <Button asChild size="lg" fullWidth>
          <Link to={ROUTES.auth}>Se connecter</Link>
        </Button>
      </AuthPanel>
    </AuthFrame>
  )
}
