import { Button } from '@capi/ui'
import { useEffect } from 'react'
import { SecondFactorStep } from '#/components/auth/SecondFactorStep'
import { PasskeySheet } from '#/components/passkeys'
import { ReauthFields } from './ReauthForm'
import { useReauthentication } from './use-reauthentication'

/**
 * Asks the owner to prove who they are again (password, or one of their
 * passkeys) before an action that hands over or destroys the account: the API
 * wants a sign-in within the last five minutes (`needsReauth`). Either way a
 * new session replaces the current one.
 *
 * The action then runs on its own button press: Safari only lets a passkey be
 * created from a user gesture, which the re-authentication round trip uses
 * up, and a destructive action stays an explicit choice. Without
 * `continueLabel` it runs as soon as the identity is confirmed (opening the
 * vault, #789: nothing to confirm twice).
 */
export function ReauthSheet({
  open,
  onOpenChange,
  email,
  purpose,
  continueLabel,
  continueDescription,
  continueVariant = 'primary',
  onContinue,
  title = 'Confirmez votre identité',
  description,
  passwordOnly = false,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  email: string
  /** Completes "Pour …, reconnectez-vous", e.g. "ajouter une passkey". */
  purpose: string
  /** The second step's button, e.g. "Ajouter la passkey"; none: no step. */
  continueLabel?: string
  /** Shown once the identity is confirmed. */
  continueDescription?: string
  continueVariant?: 'primary' | 'danger'
  onContinue: () => void
  title?: string
  /** Replaces « Pour …, reconnectez-vous : … ». */
  description?: string
  /**
   * The password only: a session whose data key is locked (#789) gets it
   * back from the password, not from a passkey that has no PRF wrapper.
   */
  passwordOnly?: boolean
}) {
  const auth = useReauthentication({ email, enabled: open })
  const { confirmed, challenge, secondStepDone, secondStepExpired, reset } =
    auth

  useEffect(() => {
    if (open) reset()
  }, [open])

  const runsAtOnce = continueLabel === undefined
  useEffect(() => {
    if (open && confirmed && runsAtOnce) onContinue()
  }, [open, confirmed, runsAtOnce])

  if (challenge && !confirmed) {
    return (
      <PasskeySheet
        open={open}
        onOpenChange={onOpenChange}
        title={title}
        description={runsAtOnce ? 'Le code reçu.' : 'Le code, puis l’action.'}
      >
        <SecondFactorStep
          challenge={challenge}
          onSignedIn={secondStepDone}
          onRestart={secondStepExpired}
        />
      </PasskeySheet>
    )
  }

  if (confirmed && !runsAtOnce) {
    return (
      <PasskeySheet
        open={open}
        onOpenChange={onOpenChange}
        title="Identité confirmée"
        description={continueDescription ?? ''}
      >
        <Button
          type="button"
          variant={continueVariant}
          className="w-full"
          onClick={onContinue}
        >
          {continueLabel}
        </Button>
      </PasskeySheet>
    )
  }

  return (
    <PasskeySheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={
        description ??
        `Pour ${purpose}, reconnectez-vous : la dernière connexion date de plus de 5 minutes.`
      }
    >
      <ReauthFields auth={auth} email={email} passwordOnly={passwordOnly} />
    </PasskeySheet>
  )
}
