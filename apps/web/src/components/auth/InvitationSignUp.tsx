import {
  BREACHED_PASSWORD_LABEL,
  isBreachedPassword,
} from '@capi/shared/password'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from '@tanstack/react-router'
import { KeyRoundIcon, LockIcon, MailIcon, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { TESTER_NOTICE } from '@capi/shared/privacy'
import {
  invitationSignUpControllerAccept,
  invitationSignUpControllerPreview,
} from '#/api'
import type { InvitationPreviewDto } from '#/api/types.gen'
import { isRateLimited, rateLimitMessage } from '#/lib/api-errors'
import { useAuth } from '#/lib/auth-context'
import {
  acceptInvitationWithPasskey,
  cancelPasskeyCeremony,
  passkeysSupported,
} from '#/lib/passkeys'
import { LegalLinks } from '#/components/shared'
import { ROUTES } from '#/lib/routes'
import { useHydrated } from '#/lib/use-hydrated'
import {
  Alert,
  AlertAction,
  AlertDescription,
  Button,
  Field,
  FieldError,
  FieldLabel,
  Input,
  PasswordInput,
  Spinner,
} from '@capi/ui'
import { AuthFooter, AuthFrame, AuthPanel } from './AuthFrame'
import { FaceIdIcon } from './FaceIdIcon'
import { invitationSchema } from './auth.schemas'
import type { InvitationValues } from './auth.schemas'

/**
 * Reads the invitation code from the link's fragment (`#code=…`, #546): a
 * fragment never reaches a server, so no log holds it. Removed from the
 * address bar at once, so it is not left in the history either.
 */
function readInvitationCode(): string | null {
  if (typeof window === 'undefined') return null
  const code = new URLSearchParams(window.location.hash.slice(1)).get('code')
  if (code) {
    window.history.replaceState(
      window.history.state,
      '',
      window.location.pathname,
    )
  }
  return code
}

type State =
  | { status: 'loading' }
  | { status: 'invalid'; message?: string }
  | { status: 'ready'; code: string; invitation: InvitationPreviewDto }

/**
 * The invited friend's sign-up page (#546), the owner's « B · Face ID
 * d'abord »: who invites them and their locked email, a big « Créer avec
 * Face ID », and « Avec un mot de passe » opening name and password in the
 * same card. Without a valid code it says sign-up is by invitation only.
 */
export function InvitationSignUp() {
  const [state, setState] = useState<State>({ status: 'loading' })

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

  return <SignUpCard code={state.code} invitation={state.invitation} />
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

function SignUpCard({
  code,
  invitation,
}: {
  code: string
  invitation: InvitationPreviewDto
}) {
  const navigate = useNavigate()
  const { refresh } = useAuth()
  const hydrated = useHydrated()
  const mounted = useRef(true)
  const [view, setView] = useState<'passkey' | 'password'>('passkey')
  const [passkeyAvailable, setPasskeyAvailable] = useState(false)
  const [passkeyPending, setPasskeyPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const form = useForm<InvitationValues>({
    resolver: zodResolver(invitationSchema),
    defaultValues: { name: invitation.name, password: '' },
  })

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
    await navigate({ to: ROUTES.welcome })
  }

  async function onPasskeyClick() {
    setError(null)
    setPasskeyPending(true)
    const result = await acceptInvitationWithPasskey(
      code,
      form.getValues('name').trim() || invitation.name,
    )
    if (!mounted.current) return
    if (result.status === 'ok') {
      await enterApp()
      return
    }
    if (result.status === 'error') setError(result.message)
    setPasskeyPending(false)
  }

  async function onSubmit(values: InvitationValues) {
    setError(null)
    const res = await invitationSignUpControllerAccept({
      body: { code, name: values.name, password: values.password },
      throwOnError: false,
    }).catch(() => null)
    if (res && isBreachedPassword(res.error)) {
      form.setError('password', { message: BREACHED_PASSWORD_LABEL })
      return
    }
    if (!res?.response?.ok) {
      setError(
        res && isRateLimited(res.response)
          ? rateLimitMessage(res.response)
          : 'Le compte n’a pas pu être créé. Le lien a peut-être expiré : demandez-en un nouveau.',
      )
      return
    }
    await enterApp()
  }

  const errorAlert = error && (
    <Alert variant="destructive">
      <AlertDescription>{error}</AlertDescription>
      <AlertAction onClick={() => setError(null)} aria-label="Fermer">
        <X className="size-3.5" />
      </AlertAction>
    </Alert>
  )

  const invitedBy = (
    <div className="bg-primary/10 flex items-center gap-3 rounded-control px-3 py-2.5">
      <span
        aria-hidden
        className="bg-primary text-primary-foreground grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold"
      >
        {(invitation.invitedBy ?? 'C').charAt(0).toUpperCase()}
      </span>
      <p className="text-sm">
        {invitation.invitedBy ? (
          <>
            <strong className="font-semibold">{invitation.invitedBy}</strong>{' '}
            vous invite sur Capi
          </>
        ) : (
          'Vous êtes invité sur Capi'
        )}
      </p>
    </div>
  )

  /** Told before the account exists (#1523); « non » is in Réglages. */
  const testerNote = invitation.tester && (
    <p className="text-muted-foreground px-1 text-sm text-pretty">
      {TESTER_NOTICE.signUp}
    </p>
  )

  const lockedEmail = (id?: string) => (
    <div className="relative">
      <Input
        id={id}
        type="email"
        value={invitation.email}
        readOnly
        aria-readonly
        autoComplete="username"
        className="text-muted-foreground pr-10"
      />
      <LockIcon
        aria-hidden
        className="text-muted-foreground absolute top-1/2 right-3 size-4 -translate-y-1/2"
      />
    </div>
  )

  return (
    <AuthFrame brand={view === 'passkey'}>
      <AuthPanel>
        {invitedBy}
        {testerNote}
        {view === 'passkey' && (
          <>
            {lockedEmail()}
            <Button
              type="button"
              size="xl"
              fullWidth
              aria-label="Créer mon compte avec une passkey"
              loading={passkeyPending}
              disabled={!hydrated}
              onClick={() => void onPasskeyClick()}
            >
              <FaceIdIcon />
              Créer avec Face ID
            </Button>
            {errorAlert}
            <Button
              type="button"
              variant="secondary"
              ghost
              size="lg"
              fullWidth
              disabled={passkeyPending}
              onClick={() => {
                setError(null)
                setView('password')
              }}
            >
              <KeyRoundIcon />
              Avec un mot de passe
            </Button>
          </>
        )}

        <form
          method="post"
          onSubmit={form.handleSubmit(onSubmit)}
          className="space-y-3"
          hidden={view !== 'password'}
          noValidate
        >
          <Field data-invalid={!!form.formState.errors.name}>
            <FieldLabel htmlFor="invitation-name">Nom</FieldLabel>
            <Input
              id="invitation-name"
              type="text"
              autoComplete="name"
              aria-invalid={!!form.formState.errors.name}
              {...form.register('name')}
            />
            {form.formState.errors.name && (
              <FieldError>{form.formState.errors.name.message}</FieldError>
            )}
          </Field>
          <Field>
            <FieldLabel htmlFor="invitation-email">Email</FieldLabel>
            {lockedEmail('invitation-email')}
          </Field>
          <Field data-invalid={!!form.formState.errors.password}>
            <FieldLabel htmlFor="invitation-password">Mot de passe</FieldLabel>
            <PasswordInput
              id="invitation-password"
              autoComplete="new-password"
              placeholder="12 caractères ou plus"
              aria-invalid={!!form.formState.errors.password}
              {...form.register('password')}
            />
            {form.formState.errors.password && (
              <FieldError>{form.formState.errors.password.message}</FieldError>
            )}
          </Field>
          {view === 'password' && errorAlert}
          <Button
            type="submit"
            size="lg"
            fullWidth
            loading={form.formState.isSubmitting}
            disabled={!hydrated}
          >
            Créer mon compte
          </Button>
          {passkeyAvailable && (
            <Button
              type="button"
              variant="secondary"
              ghost
              size="sm"
              className="mx-auto flex"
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
      </AuthPanel>
      <LegalLinks consent />
      {view === 'passkey' && (
        <AuthFooter>
          Déjà un compte ?{' '}
          <Link to={ROUTES.auth} className="text-foreground font-medium">
            Se connecter
          </Link>
        </AuthFooter>
      )}
    </AuthFrame>
  )
}
