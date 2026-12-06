import { Button, Field, FieldError, FieldLabel, PasswordInput } from '@capi/ui'
import { useQueryClient } from '@tanstack/react-query'
import { LockKeyholeOpenIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { ApiRequestError } from '#/lib/queries'
import { dataKeyKeys, unlockDataKey } from './queries'

/**
 * Opens the user's data on this device with the password (ADR 0011 B1,
 * #745), when the session could not (a Face ID without the PRF extension).
 */
export function UnlockForm({
  email,
  onDone,
}: {
  email: string
  onDone: () => void
}) {
  const id = useId()
  const queryClient = useQueryClient()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function unlock() {
    setError(null)
    setPending(true)
    try {
      await unlockDataKey({ password })
      setPassword('')
      await queryClient.invalidateQueries({ queryKey: dataKeyKeys.all })
      onDone()
    } catch (failure) {
      const status = failure instanceof ApiRequestError ? failure.status : null
      setError(
        status === 400
          ? 'Mot de passe incorrect.'
          : // Under the sign-in lockout (#827): the wait can reach 15 min.
            status === 429
            ? 'Trop de tentatives. Réessayez plus tard.'
            : 'Non ouvertes. Réessayez.',
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        void unlock()
      }}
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
      <Field data-invalid={!!error}>
        <FieldLabel htmlFor={`${id}-password`}>Mot de passe</FieldLabel>
        <PasswordInput
          id={`${id}-password`}
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          aria-invalid={!!error}
        />
        {error && <FieldError>{error}</FieldError>}
      </Field>
      <Button
        type="submit"
        size="lg"
        fullWidth
        loading={pending}
        disabled={password.length === 0}
      >
        <LockKeyholeOpenIcon />
        Ouvrir
      </Button>
    </form>
  )
}
