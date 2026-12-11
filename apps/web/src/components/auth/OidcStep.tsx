import { useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { KeyRoundIcon, LockKeyhole, X } from 'lucide-react'
import {
  Alert,
  AlertAction,
  AlertDescription,
  Button,
  Field,
  FieldLabel,
  PasswordInput,
} from '@capi/ui'
import {
  isRateLimited,
  rateLimitMessage,
  rateLimitWarning,
} from '#/lib/api-errors'
import { useAuth } from '#/lib/auth-context'
import { openWithPassword } from '#/lib/oidc'
import {
  cancelPasskeyCeremony,
  passkeysSupported,
  signInWithPasskey,
} from '#/lib/passkeys'
import { postLoginReturnPath } from '#/lib/post-login'
import { useProofOfWork } from '#/lib/proof-of-work'
import { ROUTES } from '#/lib/routes'
import { useHydrated } from '#/lib/use-hydrated'
import { FaceIdIcon } from './FaceIdIcon'

/**
 * Back from Google or Apple (#896, #897, ADR 0012, the owner's choice): it said who is
 * there, Face ID or the password now opens the data key and the session.
 * The password stands for the second step (no code asked).
 */
export function OidcStep({ onRestart }: { onRestart: () => void }) {
  const [view, setView] = useState<'passkey' | 'password'>('passkey')
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [expired, setExpired] = useState(false)
  const [passkeyAvailable, setPasskeyAvailable] = useState(false)
  const navigate = useNavigate()
  const { refresh } = useAuth()
  const proof = useProofOfWork()
  const hydrated = useHydrated()
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    const supported = passkeysSupported()
    setPasskeyAvailable(supported)
    if (!supported) setView('password')
    return () => {
      mounted.current = false
      cancelPasskeyCeremony()
    }
  }, [])

  async function enterApp() {
    await refresh()
    const back = postLoginReturnPath()
    await (back ? navigate({ href: back }) : navigate({ to: ROUTES.dashboard }))
  }

  async function onFaceId() {
    setError(null)
    setPending(true)
    const result = await signInWithPasskey()
    if (!mounted.current) return
    if (result.status === 'ok') return enterApp()
    if (result.status === 'error') setError(result.message)
    setPending(false)
  }

  async function onPassword(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    setPending(true)
    const res = await openWithPassword(password, proof.ready())
    if (!mounted.current) return
    if (!res.error) return enterApp()
    setPending(false)
    const message = JSON.stringify(res.error)
    if (isRateLimited(res.response)) setError(rateLimitMessage(res.response))
    else if (message.includes('Sign in again')) setExpired(true)
    else if (message.includes('Account suspended')) setError('Compte suspendu')
    else {
      const warning = rateLimitWarning(res.response)
      setError(
        warning
          ? `Mot de passe incorrect. ${warning}`
          : 'Mot de passe incorrect',
      )
    }
  }

  if (expired) {
    return (
      <div className="space-y-3 text-center">
        <p className="text-muted-foreground text-sm">Étape expirée</p>
        <Button type="button" size="lg" fullWidth onClick={onRestart}>
          Recommencer
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col items-center gap-2 pb-1 text-center">
        <span className="bg-primary/15 text-primary grid size-14 place-items-center rounded-full [&_svg]:size-6">
          <LockKeyhole />
        </span>
        <h1 className="font-heading text-lg font-semibold tracking-tight">
          Ouvrir mes données
        </h1>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
          <AlertAction onClick={() => setError(null)} aria-label="Fermer">
            <X className="size-3.5" />
          </AlertAction>
        </Alert>
      )}

      {view === 'passkey' ? (
        <>
          <Button
            type="button"
            size="xl"
            fullWidth
            loading={pending}
            disabled={!hydrated}
            onClick={() => void onFaceId()}
          >
            <FaceIdIcon />
            Face ID
          </Button>
          <Button
            type="button"
            variant="secondary"
            ghost
            size="lg"
            fullWidth
            disabled={pending}
            onClick={() => {
              setError(null)
              setView('password')
            }}
          >
            <KeyRoundIcon />
            Mot de passe
          </Button>
        </>
      ) : (
        <form
          method="post"
          className="space-y-3"
          onSubmit={(event) => void onPassword(event)}
        >
          <Field>
            <FieldLabel htmlFor="oidc-step-password">Mot de passe</FieldLabel>
            <PasswordInput
              id="oidc-step-password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </Field>
          <Button
            type="submit"
            size="lg"
            fullWidth
            loading={pending}
            disabled={!hydrated || password.length === 0}
          >
            Ouvrir
          </Button>
          {passkeyAvailable && (
            <Button
              type="button"
              variant="secondary"
              ghost
              size="sm"
              fullWidth
              onClick={() => {
                setError(null)
                setView('passkey')
              }}
            >
              <FaceIdIcon />
              Face ID
            </Button>
          )}
        </form>
      )}
    </div>
  )
}
