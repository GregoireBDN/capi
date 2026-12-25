import { authControllerLogin } from '#/api'
import { withProof } from './proof'

/**
 * The password again, as a new sign-in (the API's only proof of who holds
 * the phone): a new session replaces this one and holds the data key. The
 * answer may ask for the second step.
 */
export const signInAgain = (email: string, password: string) =>
  withProof((proof) =>
    authControllerLogin<true>({ body: { email, password, proof } }),
  ).then(({ data }) => data.secondFactor ?? null)
