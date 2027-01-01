import {
  BREACHED_PASSWORD_LABEL,
  isBreachedPassword,
  PASSWORD_MIN_LENGTH,
} from '@capi/shared/password'
import {
  askForLink,
  CHANGE_EMAIL,
  EMAIL_OR_LINK,
  signUpTrouble,
} from '@capi/shared/sign-up-refusal'
import type { SignUpTrouble } from '@capi/shared/sign-up-refusal'
import {
  Alert,
  AlertAction,
  AlertDescription,
  Button,
  Field,
  FieldDescription,
  FieldError,
  Input,
  PasswordInput,
} from '@capi/ui'
import { zodResolver } from '@hookform/resolvers/zod'
import { useNavigate } from '@tanstack/react-router'
import { X } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { invitationSignUpControllerAccept } from '#/api'
import type { InvitationPreviewDto } from '#/api/types.gen'
import { LegalLinks } from '#/components/shared'
import { isRateLimited, rateLimitMessage } from '#/lib/api-errors'
import { useAuth } from '#/lib/auth-context'
import { isOffline } from '#/lib/network-error'
import { ROUTES } from '#/lib/routes'
import { useHydrated } from '#/lib/use-hydrated'
import { welcomeAfterEmail, welcomeStartsAfresh } from '#/lib/welcome-resume'
import { AuthFooter, AuthFrame, AuthPanel } from './AuthFrame'
import { invitationSchema } from './auth.schemas'
import type { InvitationValues } from './auth.schemas'
import { forgetInvitationCode } from './invitation-link'
import { SignUpTroubleCard } from './SignUpTroubleCard'

/**
 * The card that makes the account, the owner's « Juste le mot de passe »
 * (2027-01-01, #1893): greeted by name, one field to fill. Invited by email,
 * the address is only shown; from a shared link (#1693), the friend types
 * their own. The name is the invitation's, changed later in the profile.
 */
export function InvitationSignUpCard({
  code,
  invitation,
}: {
  code: string
  invitation: InvitationPreviewDto
}) {
  const ownEmail = invitation.email === null
  const navigate = useNavigate()
  const { refresh } = useAuth()
  const hydrated = useHydrated()
  const [error, setError] = useState<string | null>(null)
  const [trouble, setTrouble] = useState<SignUpTrouble | null>(null)

  const form = useForm<InvitationValues>({
    resolver: zodResolver(invitationSchema),
    defaultValues: { email: invitation.email ?? '', password: '' },
  })
  const { errors } = form.formState

  async function onSubmit(values: InvitationValues) {
    setError(null)
    const res = await invitationSignUpControllerAccept({
      body: {
        code,
        name: invitation.name,
        email: ownEmail ? values.email : undefined,
        password: values.password,
      },
      throwOnError: false,
    }).catch(() => null)
    if (res && isBreachedPassword(res.error)) {
      setTrouble(null)
      form.setError('password', { message: BREACHED_PASSWORD_LABEL })
      return
    }
    if (!res?.response?.ok) {
      const response = res?.response
      const offline = isOffline()
      setTrouble(signUpTrouble(response?.status ?? 0, { ownEmail, offline }))
      setError(
        isRateLimited(response)
          ? rateLimitMessage(response)
          : 'Ça n’a pas marché, réessaie',
      )
      return
    }
    forgetInvitationCode()
    welcomeStartsAfresh()
    // An address typed here is checked first (#567), the welcome comes after.
    if (ownEmail) welcomeAfterEmail()
    await refresh()
    await navigate({ to: ROUTES.welcome })
  }

  const submit = form.handleSubmit(onSubmit)
  // What was typed is kept under it: « Réessayer » sends it again.
  if (trouble)
    return (
      <AuthFrame>
        <AuthPanel>
          <SignUpTroubleCard
            trouble={trouble}
            onRetry={() => void submit()}
            busy={form.formState.isSubmitting}
          >
            {trouble === 'link' && (
              <AuthFooter>{askForLink(invitation.invitedBy)}</AuthFooter>
            )}
            {trouble === 'email' && (
              <>
                <AuthFooter>{EMAIL_OR_LINK}</AuthFooter>
                <Button ghost onClick={() => setTrouble(null)}>
                  {CHANGE_EMAIL}
                </Button>
              </>
            )}
          </SignUpTroubleCard>
        </AuthPanel>
      </AuthFrame>
    )

  return (
    <AuthFrame line={`Bienvenue, ${invitation.name}`}>
      <AuthPanel>
        <form method="post" onSubmit={submit} className="space-y-3" noValidate>
          {ownEmail ? (
            <Field data-invalid={!!errors.email}>
              <Input
                type="email"
                inputMode="email"
                autoComplete="username"
                aria-label="Email"
                placeholder="Email"
                aria-invalid={!!errors.email}
                {...form.register('email')}
              />
              {errors.email && <FieldError>{errors.email.message}</FieldError>}
            </Field>
          ) : (
            <InvitedAddress email={invitation.email ?? ''} />
          )}
          <Field data-invalid={!!errors.password}>
            <PasswordInput
              autoComplete="new-password"
              aria-label="Mot de passe"
              placeholder="Mot de passe"
              aria-invalid={!!errors.password}
              {...form.register('password')}
            />
            {errors.password ? (
              <FieldError>{errors.password.message}</FieldError>
            ) : (
              <FieldDescription className="pl-3 text-xs">
                {PASSWORD_MIN_LENGTH} caractères ou plus
              </FieldDescription>
            )}
          </Field>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
              <AlertAction onClick={() => setError(null)} aria-label="Fermer">
                <X className="size-3.5" />
              </AlertAction>
            </Alert>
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
        </form>
      </AuthPanel>
      <LegalLinks consent />
    </AuthFrame>
  )
}

/**
 * The address the invitation was sent to: shown, never changed nor sent.
 * The hidden field tells a password manager whose password it saves.
 */
function InvitedAddress({ email }: { email: string }) {
  return (
    <>
      <p className="text-muted-foreground text-center text-sm break-all">
        {email}
      </p>
      <input
        type="email"
        value={email}
        readOnly
        autoComplete="username"
        aria-hidden
        tabIndex={-1}
        className="sr-only"
      />
    </>
  )
}
