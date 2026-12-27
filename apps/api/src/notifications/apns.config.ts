import { z } from 'zod'
import type { ApnsKey } from './apns-client'

/**
 * Apple's push key for the installed app's notifications (#1501), read
 * from the environment at boot, beside `config/env.ts` (which may only
 * shrink, #970): the key made in the Apple Developer account (its
 * 10-character id, the team's id, the `.p8` file's text, its new lines as
 * they are or written `\n`) and the app's bundle id. All four or none:
 * without them the native channel is off and nothing is sent.
 */
const empty = (value: unknown) => (value === '' ? undefined : value)
const apnsEnv = z.object({
  APNS_KEY_ID: z.preprocess(
    empty,
    z
      .string()
      .regex(/^[A-Z0-9]{10}$/, 'the 10-character key id')
      .optional(),
  ),
  APNS_TEAM_ID: z.preprocess(
    empty,
    z
      .string()
      .regex(/^[A-Z0-9]{10}$/, 'the 10-character team id')
      .optional(),
  ),
  APNS_PRIVATE_KEY: z.preprocess(
    (value) =>
      typeof value === 'string' ? empty(value.replaceAll('\\n', '\n')) : value,
    z
      .string()
      .regex(
        /^-----BEGIN PRIVATE KEY-----\n[A-Za-z0-9+/=\n]+\n-----END PRIVATE KEY-----\n?$/,
        'the text of the .p8 key file',
      )
      .optional(),
  ),
  APNS_TOPIC: z.preprocess(
    empty,
    z
      .string()
      .regex(/^[A-Za-z0-9.-]{3,155}$/, "the app's bundle id")
      .optional(),
  ),
})

/**
 * The key set up in `source` (the process environment by default); null =
 * the native channel is off. Never says a value in its error.
 */
export function apnsKeyFrom(
  source: Record<string, string | undefined> = process.env,
): ApnsKey | null {
  const parsed = apnsEnv.safeParse(source)
  if (!parsed.success) {
    const names = parsed.error.issues.map(
      (issue) => `  - ${issue.path.join('.')}: ${issue.message}`,
    )
    throw new Error(`Invalid environment configuration:\n${names.join('\n')}`)
  }
  const {
    APNS_KEY_ID: keyId,
    APNS_TEAM_ID: teamId,
    APNS_PRIVATE_KEY: privateKey,
    APNS_TOPIC: topic,
  } = parsed.data
  if (!keyId && !teamId && !privateKey && !topic) return null
  if (!keyId || !teamId || !privateKey || !topic) {
    throw new Error(
      'Invalid environment configuration:\n  - APNS_KEY_ID / APNS_TEAM_ID / APNS_PRIVATE_KEY / APNS_TOPIC: set all four or none',
    )
  }
  return { keyId, teamId, privateKey, topic }
}
