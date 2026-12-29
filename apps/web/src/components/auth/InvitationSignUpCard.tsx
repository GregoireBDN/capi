import { TESTER_NOTICE } from '@capi/shared/privacy'
import {
  BREACHED_PASSWORD_LABEL,
  isBreachedPassword,
} from '@capi/shared/password'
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
} from '@capi/ui'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from '@tanstack/react-router'
import { KeyRoundIcon, LockIcon, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import type { UseFormReturn } from 'react-hook-form'
import { invitationSignUpControllerAccept } from '#/api'
import type { InvitationPreviewDto } from '#/api/types.gen'
import { LegalLinks } from '#/components/shared'
import { isRateLimited, rateLimitMessage } from '#/lib/api-errors'
import { useAuth } from '#/lib/auth-context'
import {
  acceptInvitationWithPasskey,
  cancelPasskeyCeremony,
  passkeysSupported,
} from '#/lib/passkeys'
import { ROUTES } from '#/lib/routes'
import { useHydrated } from '#/lib/use-hydrated'
import { welcomeAfterEmail } from '#/lib/welcome-resume'
import { AuthFooter, AuthFrame, AuthPanel } from './AuthFrame'
import { invitationSchema } from './auth.schemas'
import type { InvitationValues } from './auth.schemas'
import { FaceIdIcon } from './FaceIdIcon'
import { forgetInvitationCode, installsTheApp } from './invitation-link'

/**
 * The card that makes the account, the owner's « B · Face ID d'abord »
 * (#546): a big « Créer avec Face ID », and « Avec un mot de passe » opening
 * name and password in the same card. Invited by email, the address is
 * locked; from a shared link (#1693), the friend types their own.
 */
export function InvitationSignUpCard({
  code,
  invitation,
}: {
  code: string
  invitation: InvitationPreviewDto
}) {
  const ownEmail = invitation.email === null
  /** The iPhone app takes a password: someone who installs it needs one. */
  const passwordOnly = ownEmail && installsTheApp(invitation)
  const navigate = useNavigate()
  const { refresh } = useAuth()
  const hydrated = useHydrated()
  const mounted = useRef(true)
  const [view, setView] = useState<'passkey' | 'password'>(
    passwordOnly ? 'password' : 'passkey',
  )
  const [passkeyAvailable, setPasskeyAvailable] = useState(false)
  const [passkeyPending, setPasskeyPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const form = useForm<InvitationValues>({
    resolver: zodResolver(invitationSchema),
    defaultValues: {
      name: invitation.name,
      email: invitation.email ?? '',
      password: '',
    },
  })

  useEffect(() => {
    mounted.current = true
    const supported = !passwordOnly && passkeysSupported()
    setPasskeyAvailable(supported)
    if (!supported) setView('password')
    return () => {
      mounted.current = false
      cancelPasskeyCeremony()
    }
  }, [passwordOnly])

  /** The address to send: none when the invitation already has it. */
  const typedEmail = (email: string) => (ownEmail ? email : undefined)

  async function enterApp() {
    forgetInvitationCode()
    // An address typed here is checked first (#567), the welcome comes after.
    if (ownEmail) welcomeAfterEmail()
    await refresh()
    await navigate({ to: ROUTES.welcome })
  }

  async function onPasskeyClick() {
    setError(null)
    if (!(await form.trigger('email'))) return
    setPasskeyPending(true)
    const result = await acceptInvitationWithPasskey(
      {
        code,
        name: form.getValues('name').trim() || invitation.name,
        email: typedEmail(form.getValues('email')),
      },
      refusedMessage(ownEmail),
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
      body: {
        code,
        name: values.name,
        email: typedEmail(values.email),
        password: values.password,
      },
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
          : refusedMessage(ownEmail),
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

  /** Told before the account exists (#1523); « non » is in Réglages. */
  const testerNote = invitation.tester && (
    <p className="text-muted-foreground px-1 text-sm text-pretty">
      {TESTER_NOTICE.signUp}
    </p>
  )

  return (
    <AuthFrame brand={view === 'passkey'}>
      <AuthPanel title={ownEmail ? 'Créer mon compte' : undefined}>
        {!ownEmail && <InvitedBy name={invitation.invitedBy} />}
        {view === 'passkey' && (
          <>
            <EmailField form={form} locked={invitation.email} />
            {testerNote}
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
          {view === 'password' && (
            <PasswordFields form={form} locked={invitation.email} />
          )}
          {view === 'password' && (
            <>
              {testerNote}
              {errorAlert}
            </>
          )}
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

interface FieldsProps {
  form: UseFormReturn<InvitationValues>
  /** The invitation's own address; null for a shared link: typed here. */
  locked: string | null
}

/** Name, email and password, for « Avec un mot de passe ». */
function PasswordFields({ form, locked }: FieldsProps) {
  const { errors } = form.formState
  return (
    <>
      <Field data-invalid={!!errors.name}>
        <FieldLabel htmlFor="invitation-name">Nom</FieldLabel>
        <Input
          id="invitation-name"
          type="text"
          autoComplete="name"
          aria-invalid={!!errors.name}
          {...form.register('name')}
        />
        {errors.name && <FieldError>{errors.name.message}</FieldError>}
      </Field>
      <EmailField id="invitation-email" form={form} locked={locked} />
      <Field data-invalid={!!errors.password}>
        <FieldLabel htmlFor="invitation-password">Mot de passe</FieldLabel>
        <PasswordInput
          id="invitation-password"
          autoComplete="new-password"
          placeholder="12 caractères ou plus"
          aria-invalid={!!errors.password}
          {...form.register('password')}
        />
        {errors.password && <FieldError>{errors.password.message}</FieldError>}
      </Field>
    </>
  )
}

/** With an `id`, under its label; without, the field says what it takes. */
function EmailField({ id, form, locked }: FieldsProps & { id?: string }) {
  const error = form.formState.errors.email
  return (
    <Field data-invalid={!!error}>
      {id && <FieldLabel htmlFor={id}>Email</FieldLabel>}
      {locked === null ? (
        <Input
          id={id}
          type="email"
          inputMode="email"
          autoComplete="username"
          aria-label={id ? undefined : 'Email'}
          placeholder={id ? undefined : 'Votre email'}
          aria-invalid={!!error}
          {...form.register('email')}
        />
      ) : (
        <LockedEmail id={id} email={locked} />
      )}
      {error && <FieldError>{error.message}</FieldError>}
    </Field>
  )
}

function InvitedBy({ name }: { name: string | null }) {
  return (
    <div className="bg-primary/10 flex items-center gap-3 rounded-control px-3 py-2.5">
      <span
        aria-hidden
        className="bg-primary text-primary-foreground grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold"
      >
        {(name ?? 'C').charAt(0).toUpperCase()}
      </span>
      <p className="text-sm">
        {name ? (
          <>
            <strong className="font-semibold">{name}</strong> vous invite sur
            Capi
          </>
        ) : (
          'Vous êtes invité sur Capi'
        )}
      </p>
    </div>
  )
}

/** The address the invitation was sent to: shown, never changed here. */
function LockedEmail({ id, email }: { id?: string; email: string }) {
  return (
    <div className="relative">
      <Input
        id={id}
        type="email"
        value={email}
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
}

/**
 * The API gives one answer for a spent link and a used address, so nobody
 * can ask which addresses have an account: the sentence says both.
 */
const refusedMessage = (ownEmail: boolean) =>
  ownEmail
    ? 'Le compte n’a pas pu être créé : cet email a déjà un compte, ou le lien a expiré.'
    : 'Le compte n’a pas pu être créé. Le lien a peut-être expiré : demandez-en un nouveau.'
