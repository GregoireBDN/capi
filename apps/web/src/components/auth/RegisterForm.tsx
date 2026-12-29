import {
  BREACHED_PASSWORD_LABEL,
  isBreachedPassword,
} from '@capi/shared/password'
import { isProofOfWorkRequired } from '@capi/shared/proof-of-work'
import { PROOF_FAILED_MESSAGE, useProofOfWork } from '#/lib/proof-of-work'
import { authControllerRegister } from '#/api'
import { isRateLimited, rateLimitMessage } from '#/lib/api-errors'
import { useAuth } from '#/lib/auth-context'
import { ROUTES } from '#/lib/routes'
import { zodResolver } from '@hookform/resolvers/zod'
import { useNavigate } from '@tanstack/react-router'
import {
  Button,
  Field,
  FieldError,
  FieldLabel,
  Input,
  PasswordInput,
} from '@capi/ui'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { registerSchema } from './auth.schemas'
import type { RegisterValues } from './auth.schemas'
import { useHydrated } from '#/lib/use-hydrated'

/** Single-user instance: the API answers 403 once the owner account exists. */
const REGISTRATION_CLOSED_MESSAGE =
  'Les inscriptions sont fermées : un compte existe déjà sur cette instance.'

export function RegisterForm() {
  const navigate = useNavigate()
  const { refresh } = useAuth()

  // The anti-bot check (#567), solved while the form is filled.
  const proof = useProofOfWork()
  const hydrated = useHydrated()
  const form = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { email: '', name: '', password: '' },
  })

  async function onSubmit(values: RegisterValues) {
    const res = await authControllerRegister({
      body: {
        email: values.email,
        name: values.name,
        password: values.password,
        proof: await proof.take(),
      },
      throwOnError: false,
    })
    if (isBreachedPassword(res.error)) {
      form.setError('password', { message: BREACHED_PASSWORD_LABEL })
      return
    }
    if (res.error) {
      toast.error(
        isRateLimited(res.response)
          ? rateLimitMessage(res.response)
          : isProofOfWorkRequired(res.error)
            ? PROOF_FAILED_MESSAGE
            : res.response?.status === 403
              ? REGISTRATION_CLOSED_MESSAGE
              : getErrorMessage(res.error),
      )
      return
    }
    await refresh()
    await navigate({ to: ROUTES.verifyEmail })
  }

  return (
    <form
      method="post"
      onSubmit={form.handleSubmit(onSubmit)}
      className="space-y-3"
      noValidate
    >
      <Field data-invalid={!!form.formState.errors.name}>
        <FieldLabel htmlFor="register-name">Nom</FieldLabel>
        <Input
          id="register-name"
          type="text"
          autoComplete="name"
          aria-invalid={!!form.formState.errors.name}
          {...form.register('name')}
        />
        {form.formState.errors.name && (
          <FieldError>{form.formState.errors.name.message}</FieldError>
        )}
      </Field>

      <Field data-invalid={!!form.formState.errors.email}>
        <FieldLabel htmlFor="register-email">Email</FieldLabel>
        <Input
          id="register-email"
          type="email"
          autoComplete="email"
          aria-invalid={!!form.formState.errors.email}
          {...form.register('email')}
        />
        {form.formState.errors.email && (
          <FieldError>{form.formState.errors.email.message}</FieldError>
        )}
      </Field>

      <Field data-invalid={!!form.formState.errors.password}>
        <FieldLabel htmlFor="register-password">Mot de passe</FieldLabel>
        <PasswordInput
          id="register-password"
          autoComplete="new-password"
          aria-invalid={!!form.formState.errors.password}
          {...form.register('password')}
        />
        {form.formState.errors.password && (
          <FieldError>{form.formState.errors.password.message}</FieldError>
        )}
      </Field>

      <Button
        type="submit"
        size="lg"
        fullWidth
        loading={form.formState.isSubmitting}
        disabled={!hydrated}
      >
        Créer un compte
      </Button>
    </form>
  )
}

function getErrorMessage(error: unknown): string {
  if (
    error &&
    typeof error === 'object' &&
    'message' in error &&
    typeof error.message === 'string'
  ) {
    return (error as { message: string }).message
  }
  return 'Ça n’a pas marché, réessayez'
}
