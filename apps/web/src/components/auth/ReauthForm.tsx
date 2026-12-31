import {
  Alert,
  AlertDescription,
  Button,
  Field,
  FieldLabel,
  PasswordInput,
} from '@capi/ui'
import { KeyRoundIcon } from 'lucide-react'
import { useEffect, useId } from 'react'
import { SecondFactorStep } from './SecondFactorStep'
import { useReauthentication } from './use-reauthentication'

/** The passkey's key, then the password and « Confirmer ». */
export function ReauthFields({
  auth,
  email,
  passwordOnly = false,
}: {
  auth: ReturnType<typeof useReauthentication>
  email: string
  passwordOnly?: boolean
}) {
  const id = useId()
  const {
    password,
    setPassword,
    error,
    pending,
    canUsePasskey,
    confirmWithPassword,
    confirmWithPasskey,
  } = auth
  return (
    <>
      {canUsePasskey && !passwordOnly && (
        <Button
          type="button"
          variant="secondary"
          outline
          className="w-full"
          loading={pending === 'passkey'}
          disabled={pending === 'password'}
          onClick={() => void confirmWithPasskey()}
        >
          <KeyRoundIcon />
          Cet appareil
        </Button>
      )}
      <form
        method="post"
        noValidate
        onSubmit={confirmWithPassword}
        className="space-y-4"
      >
        {/* Lets the password manager match the account. */}
        <input
          type="email"
          name="username"
          autoComplete="username"
          value={email}
          readOnly
          hidden
        />
        <Field>
          <FieldLabel htmlFor={`${id}-password`}>Mot de passe</FieldLabel>
          <PasswordInput
            id={`${id}-password`}
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </Field>
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <Button
          type="submit"
          className="w-full"
          loading={pending === 'password'}
          disabled={pending === 'passkey'}
        >
          Confirmer
        </Button>
      </form>
    </>
  )
}

/**
 * Who one is again, in the page or panel already open (#1821): the same
 * steps as `ReauthSheet` for a flow that must not raise a second panel.
 */
export function ReauthForm({
  email,
  onConfirmed,
}: {
  email: string
  onConfirmed: () => void
}) {
  const auth = useReauthentication({ email, enabled: true })
  const { confirmed } = auth
  useEffect(() => {
    if (confirmed) onConfirmed()
  }, [confirmed])
  if (auth.challenge && !confirmed)
    return (
      <SecondFactorStep
        challenge={auth.challenge}
        onSignedIn={auth.secondStepDone}
        onRestart={auth.secondStepExpired}
      />
    )
  return <ReauthFields auth={auth} email={email} />
}
