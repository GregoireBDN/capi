import {
  BREACHED_PASSWORD_LABEL,
  isBreachedPassword,
} from '#/lib/proof-of-work'
import { zodResolver } from '@hookform/resolvers/zod'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { authControllerResetPassword } from '#/api'
import { newPasswordField } from '#/components/auth/auth.schemas'
import { ROUTES } from '#/lib/routes'
import { AuthFooter, AuthFrame, AuthPanel } from '#/components/auth/AuthFrame'
import {
  Button,
  Checkbox,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Input,
  Label,
  PasswordInput,
} from '@capi/ui'
import { KeyRoundIcon, TriangleAlertIcon } from 'lucide-react'
import { useHydrated } from '#/lib/use-hydrated'

export const Route = createFileRoute('/reset-password')({
  validateSearch: z.object({ token: z.string().optional() }),
  component: ResetPasswordPage,
})

const resetSchema = z
  .object({
    password: newPasswordField,
    confirm: z.string().min(1, 'Confirmez le mot de passe'),
    revokeAccessTokens: z.boolean(),
  })
  .refine((d) => d.password === d.confirm, {
    message: 'Les mots de passe ne correspondent pas',
    path: ['confirm'],
  })

type ResetValues = z.infer<typeof resetSchema>

function ResetPasswordPage() {
  const { token } = Route.useSearch()
  const navigate = useNavigate()
  const [done, setDone] = useState(false)
  // #745: the account has a data key; without the recovery key its
  // encrypted text is lost, said before anything happens.
  const [recovery, setRecovery] = useState<'ask' | 'without' | null>(null)
  const [recoveryKey, setRecoveryKey] = useState('')
  const [recoveryError, setRecoveryError] = useState<string | null>(null)

  const hydrated = useHydrated()
  const form = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { password: '', confirm: '', revokeAccessTokens: false },
  })

  async function onSubmit(values: ResetValues) {
    if (!token) {
      toast.error('Lien invalide ou expiré')
      return
    }

    const res = await authControllerResetPassword({
      body: {
        token,
        password: values.password,
        revokeAccessTokens: values.revokeAccessTokens,
        ...(recovery === 'ask' && recoveryKey.trim()
          ? { recoveryKey: recoveryKey.trim() }
          : {}),
        ...(recovery === 'without' ? { loseEncryptedText: true } : {}),
      },
      throwOnError: false,
    })

    if (isBreachedPassword(res.error)) {
      form.setError('password', { message: BREACHED_PASSWORD_LABEL })
      return
    }
    if (res.error) {
      const messages = apiMessages(res.error)
      if (messages.includes(RECOVERY_KEY_NEEDED)) {
        setRecovery('ask')
        return
      }
      if (messages.includes(WRONG_RECOVERY_KEY)) {
        setRecoveryError('Ce n’est pas la bonne clé.')
        return
      }
      toast.error(getErrorMessage(res.error))
      return
    }

    setDone(true)
    toast.success('Mot de passe mis à jour')
    setTimeout(() => navigate({ to: ROUTES.auth }), 2000)
  }

  if (!token) {
    return (
      <AuthFrame>
        <AuthPanel title="Lien invalide">
          <p className="text-muted-foreground text-center text-sm text-balance">
            Ce lien a expiré ou a déjà servi.
          </p>
          <Button asChild size="lg" fullWidth>
            <a href={ROUTES.auth}>Retour à la connexion</a>
          </Button>
        </AuthPanel>
      </AuthFrame>
    )
  }

  return (
    <AuthFrame>
      <AuthPanel title="Nouveau mot de passe">
        {done ? (
          <p className="text-muted-foreground text-center text-sm py-4">
            Mot de passe mis à jour. Toutes vos sessions ont été fermées :
            reconnectez-vous. Redirection en cours…
          </p>
        ) : (
          <form
            method="post"
            onSubmit={form.handleSubmit(onSubmit)}
            className="space-y-3"
            noValidate
          >
            <Field data-invalid={!!form.formState.errors.password}>
              <FieldLabel htmlFor="new-password">Mot de passe</FieldLabel>
              <PasswordInput
                id="new-password"
                autoComplete="new-password"
                aria-invalid={!!form.formState.errors.password}
                {...form.register('password')}
              />
              {form.formState.errors.password && (
                <FieldError>
                  {form.formState.errors.password.message}
                </FieldError>
              )}
            </Field>

            <Field data-invalid={!!form.formState.errors.confirm}>
              <FieldLabel htmlFor="confirm-password">Confirmer</FieldLabel>
              <PasswordInput
                id="confirm-password"
                autoComplete="new-password"
                aria-invalid={!!form.formState.errors.confirm}
                {...form.register('confirm')}
              />
              {form.formState.errors.confirm && (
                <FieldError>{form.formState.errors.confirm.message}</FieldError>
              )}
            </Field>

            <Field>
              <div className="flex min-h-11 items-start gap-2 py-1">
                <Checkbox
                  id="revoke-access-tokens"
                  className="mt-0.5"
                  checked={form.watch('revokeAccessTokens')}
                  onCheckedChange={(value) =>
                    form.setValue('revokeAccessTokens', value === true)
                  }
                />
                <Label htmlFor="revoke-access-tokens" className="font-normal">
                  Déconnecter aussi Claude et les scripts
                </Label>
              </div>
            </Field>

            {recovery === 'ask' && (
              <Field data-invalid={!!recoveryError}>
                <FieldLabel
                  htmlFor="recovery-key"
                  className="flex items-center gap-2"
                >
                  <KeyRoundIcon className="text-muted-foreground size-4" />
                  Clé de secours
                </FieldLabel>
                <Input
                  id="recovery-key"
                  value={recoveryKey}
                  onChange={(event) => {
                    setRecoveryKey(event.target.value)
                    setRecoveryError(null)
                  }}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  placeholder="XXXX-XXXX-…"
                  className="font-mono"
                  aria-invalid={!!recoveryError}
                />
                {recoveryError ? (
                  <FieldError>{recoveryError}</FieldError>
                ) : (
                  <FieldDescription>
                    Elle garde vos libellés et vos notes lisibles.
                  </FieldDescription>
                )}
              </Field>
            )}

            {recovery === 'without' && (
              <p
                role="alert"
                className="text-destructive flex items-start gap-2 text-sm"
              >
                <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" />
                Sans elle, vos libellés et vos notes deviennent illisibles. Vos
                montants restent.
              </p>
            )}

            <Button
              type="submit"
              size="lg"
              fullWidth
              variant={recovery === 'without' ? 'danger' : undefined}
              loading={form.formState.isSubmitting}
              disabled={
                !hydrated || (recovery === 'ask' && !recoveryKey.trim())
              }
            >
              {recovery === 'without' ? 'Continuer sans la clé' : 'Enregistrer'}
            </Button>

            {recovery !== null && (
              <Button
                type="button"
                variant="secondary"
                link
                size="sm"
                className="touch-hitbox w-full"
                onClick={() =>
                  setRecovery(recovery === 'ask' ? 'without' : 'ask')
                }
              >
                {recovery === 'ask' ? 'Je ne l’ai pas' : 'J’ai ma clé'}
              </Button>
            )}
          </form>
        )}
      </AuthPanel>
      <AuthFooter>
        <Button asChild variant="secondary" link size="xs">
          <a href={ROUTES.auth}>Retour à la connexion</a>
        </Button>
      </AuthFooter>
    </AuthFrame>
  )
}

const RECOVERY_KEY_NEEDED = 'Recovery key needed'
const WRONG_RECOVERY_KEY = 'Wrong recovery key'

function apiMessages(error: unknown): unknown[] {
  const message =
    error && typeof error === 'object' && 'message' in error
      ? error.message
      : undefined
  return Array.isArray(message) ? message : [message]
}

/** French message for a refused reset (API messages stay untranslated). */
function getErrorMessage(error: unknown): string {
  const messages = apiMessages(error)
  if (messages.includes('Invalid or expired token')) {
    return 'Lien invalide, expiré ou déjà utilisé. Demandez-en un nouveau.'
  }
  return 'Une erreur est survenue'
}
