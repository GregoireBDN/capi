import { z } from 'zod'

/** What the emails say and link to; the mail server is in `env.ts`. */
export const emailEnv = {
  // The sender's address: emails go out as `Capi <EMAIL_FROM>` (#677), with
  // their Message-ID on its domain. A value with its own name (`Name <a@b>`)
  // is kept as is. EMAIL_REPLY_TO (optional) receives the answers.
  EMAIL_FROM: z.string().default('noreply@capi.app'),
  EMAIL_REPLY_TO: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().min(1).optional(),
  ),
  // TestFlight's public link (#1666): the invitation and the welcome then have
  // an « Installer l'app » button. Empty = they say the app is coming (#1844).
  TESTFLIGHT_URL: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z
      .string()
      .regex(
        /^https:\/\/testflight\.apple\.com\/join\/[A-Za-z0-9]+$/,
        'the public link of TestFlight',
      )
      .optional(),
  ),
}
