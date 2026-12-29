import { newPasswordProblem } from '@capi/shared/password'
import { z } from 'zod'

const emailField = z.email('Email invalide')

/** A password being set (sign-up, reset, change), under the API's rules. */
export const newPasswordField = z.string().superRefine((value, context) => {
  const message = newPasswordProblem(value)
  if (message) context.addIssue({ code: 'custom', message })
})

/** A password typed to sign in: older ones may be shorter than 12. */
const currentPasswordField = z.string().min(1, 'Mot de passe requis')

export const loginSchema = z.object({
  email: emailField,
  password: currentPasswordField,
})

/**
 * No « Confirmer » field (#543): the eye of the password field lets the owner
 * check what was typed, and the form fits one phone screen.
 */
export const registerSchema = z.object({
  email: emailField,
  name: z.string().min(1, 'Nom requis'),
  password: newPasswordField,
})

/** An invited account (#546): the email is typed for a shared link (#1693). */
export const invitationSchema = z.object({
  name: z.string().trim().min(1, 'Nom requis'),
  email: emailField,
  password: newPasswordField,
})
export type InvitationValues = z.infer<typeof invitationSchema>

export const forgotSchema = z.object({
  email: emailField,
})

export const changePasswordSchema = z
  .object({
    currentPassword: currentPasswordField,
    newPassword: newPasswordField,
    confirm: z.string().min(1, 'Confirmez le mot de passe'),
    revokeAccessTokens: z.boolean(),
  })
  .refine((d) => d.newPassword === d.confirm, {
    message: 'Les mots de passe ne correspondent pas',
    path: ['confirm'],
  })
  .refine((d) => d.newPassword !== d.currentPassword, {
    message: 'Choisissez un mot de passe différent de l’actuel',
    path: ['newPassword'],
  })

export type LoginValues = z.infer<typeof loginSchema>
export type RegisterValues = z.infer<typeof registerSchema>
export type ForgotValues = z.infer<typeof forgotSchema>
export type ChangePasswordValues = z.infer<typeof changePasswordSchema>
