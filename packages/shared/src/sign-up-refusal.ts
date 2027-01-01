/**
 * What the sign-up page says of a refused invitation (#546, #1916), the same
 * on the web and in the app. The API gives one answer for a spent link and a
 * used address, so nobody can ask which addresses have an account.
 */
export const signUpRefused = (ownEmail: boolean) =>
  ownEmail
    ? 'Cet email a déjà un compte, ou le lien a expiré'
    : 'Ce lien a expiré ou a déjà servi'

/** The way out beside it: the account may well be theirs. */
export const HAVE_ACCOUNT = 'J’ai déjà un compte'
