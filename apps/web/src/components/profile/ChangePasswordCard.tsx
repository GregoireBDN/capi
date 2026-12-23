import {
  BREACHED_PASSWORD_LABEL,
  isBreachedPassword,
} from '@capi/shared/password'
import {
  Alert,
  AlertDescription,
  Button,
  Checkbox,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Label,
  PasswordInput,
} from '@capi/ui'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { authControllerChangePassword } from '#/api'
import { accessTokenKeys } from '#/components/access-tokens'
import { changePasswordSchema, ReauthSheet } from '#/components/auth'
import type { ChangePasswordValues } from '#/components/auth'
import { ApiRequestError, unwrap } from '#/lib/queries'
import { useModuleOn } from '#/lib/modules'
import { needsReauth } from '#/lib/reauth'
import { useHydrated } from '#/lib/use-hydrated'

const WRONG_CURRENT_PASSWORD = 'Current password is incorrect'
const SAME_PASSWORD = 'New password must differ from the current one'

const emptyValues: ChangePasswordValues = {
  currentPassword: '',
  newPassword: '',
  confirm: '',
  revokeAccessTokens: false,
}

/**
 * Sécurité › « Mot de passe » sheet: changes the password with the current one. The API also
 * wants a fresh session: when the last sign-in is too old, `ReauthSheet`
 * asks for the password or a passkey, then the same values are sent again.
 * Every other session is ended; this one stays signed in.
 */
export function ChangePasswordCard({
  email,
  onDone,
}: {
  email: string
  /** After a change, e.g. to close the sheet it sits in. */
  onDone?: () => void
}) {
  const id = useId()
  const queryClient = useQueryClient()
  const [reauthOpen, setReauthOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const hydrated = useHydrated()
  // No trace of AI while « Assistant IA » is off (#1053).
  const assistant = useModuleOn('assistant')
  const form = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: emptyValues,
  })
  const { errors, isSubmitting } = form.formState

  async function submit(values: ChangePasswordValues) {
    setError(null)
    try {
      await unwrap(
        authControllerChangePassword({
          body: {
            currentPassword: values.currentPassword,
            newPassword: values.newPassword,
            revokeAccessTokens: values.revokeAccessTokens,
          },
          throwOnError: false,
        }),
      )
    } catch (failure) {
      if (needsReauth(failure)) {
        setReauthOpen(true)
        return
      }
      const apiMessage =
        failure instanceof ApiRequestError ? failure.apiMessage : null
      if (apiMessage?.includes(WRONG_CURRENT_PASSWORD)) {
        form.setError('currentPassword', {
          message: 'Mot de passe actuel incorrect.',
        })
      } else if (isBreachedPassword(apiMessage)) {
        form.setError('newPassword', { message: BREACHED_PASSWORD_LABEL })
      } else if (apiMessage?.includes(SAME_PASSWORD)) {
        form.setError('newPassword', {
          message: 'Choisissez un mot de passe différent de l’actuel',
        })
      } else if (failure instanceof ApiRequestError && failure.status === 429) {
        // The sign-in lockout (#827) can make it wait up to 15 minutes.
        setError('Trop de tentatives. Réessayez plus tard.')
      } else if (
        failure instanceof ApiRequestError &&
        failure.status === null
      ) {
        setError('Connexion impossible. Vérifiez votre réseau et réessayez.')
      } else {
        setError('Le mot de passe n’a pas pu être changé. Réessayez.')
      }
      return
    }
    form.reset(emptyValues)
    toast.success(
      values.revokeAccessTokens
        ? 'Mot de passe changé. Vos autres sessions, vos jetons d’accès et vos applications connectées ont été révoqués.'
        : 'Mot de passe changé. Vos autres sessions ont été fermées.',
    )
    if (values.revokeAccessTokens) {
      await queryClient.invalidateQueries({ queryKey: accessTokenKeys.all })
    }
    onDone?.()
  }

  return (
    <>
      <form
        method="post"
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit(submit)}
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
        <Field data-invalid={!!errors.currentPassword}>
          <FieldLabel htmlFor={`${id}-current`}>Mot de passe actuel</FieldLabel>
          <PasswordInput
            id={`${id}-current`}
            autoComplete="current-password"
            aria-invalid={!!errors.currentPassword}
            {...form.register('currentPassword')}
          />
          {errors.currentPassword && (
            <FieldError>{errors.currentPassword.message}</FieldError>
          )}
        </Field>
        <Field data-invalid={!!errors.newPassword}>
          <FieldLabel htmlFor={`${id}-new`}>Nouveau mot de passe</FieldLabel>
          <PasswordInput
            id={`${id}-new`}
            autoComplete="new-password"
            aria-invalid={!!errors.newPassword}
            {...form.register('newPassword')}
          />
          {errors.newPassword ? (
            <FieldError>{errors.newPassword.message}</FieldError>
          ) : (
            <FieldDescription>Au moins 12 caractères.</FieldDescription>
          )}
        </Field>
        <Field data-invalid={!!errors.confirm}>
          <FieldLabel htmlFor={`${id}-confirm`}>
            Confirmer le nouveau mot de passe
          </FieldLabel>
          <PasswordInput
            id={`${id}-confirm`}
            autoComplete="new-password"
            aria-invalid={!!errors.confirm}
            {...form.register('confirm')}
          />
          {errors.confirm && <FieldError>{errors.confirm.message}</FieldError>}
        </Field>
        <div className="flex min-h-11 items-center gap-2 py-1">
          <Checkbox
            id={`${id}-tokens`}
            checked={form.watch('revokeAccessTokens')}
            onCheckedChange={(value) =>
              form.setValue('revokeAccessTokens', value === true)
            }
          />
          <Label htmlFor={`${id}-tokens`} className="cap-trim font-normal">
            {assistant ? 'Couper aussi Claude' : 'Couper aussi les scripts'}
          </Label>
        </div>
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <div className="flex justify-end">
          <Button
            type="submit"
            className="w-full"
            loading={isSubmitting}
            disabled={!hydrated}
          >
            Changer le mot de passe
          </Button>
        </div>
      </form>

      <ReauthSheet
        open={reauthOpen}
        onOpenChange={setReauthOpen}
        email={email}
        purpose="changer de mot de passe"
        continueLabel="Changer le mot de passe"
        continueDescription="Vous pouvez maintenant changer le mot de passe."
        onContinue={() => {
          setReauthOpen(false)
          void form.handleSubmit(submit)()
        }}
      />
    </>
  )
}
