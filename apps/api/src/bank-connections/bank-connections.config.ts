import { z } from 'zod'
import type { BankProvider } from './bank-providers'
import { EnableBankingConnector } from './enable-banking/enable-banking.connector'

/**
 * The providers this server has a key for (#1312), read from the environment
 * at boot, beside `config/env.ts` (which may only shrink, #970). None by
 * default: bank connections are then off.
 */
const optional = z.preprocess(
  (value) => (value === '' ? undefined : value),
  z.string().optional(),
)
const enableBankingEnv = z.object({
  ENABLE_BANKING_APPLICATION_ID: optional,
  /** The application's `.pem` file in base64, on one line. */
  ENABLE_BANKING_PRIVATE_KEY: optional,
  /** The one Capi account it serves: its free use is for one's own accounts. */
  ENABLE_BANKING_USER_EMAIL: optional,
})

/** The providers set up in `source` (the process environment by default). */
export function bankProvidersFrom(
  source: Record<string, string | undefined> = process.env,
): BankProvider[] {
  const {
    ENABLE_BANKING_APPLICATION_ID: applicationId,
    ENABLE_BANKING_PRIVATE_KEY: key,
    ENABLE_BANKING_USER_EMAIL: onlyFor,
  } = enableBankingEnv.parse(source)
  if (!applicationId && !key && !onlyFor) return []
  if (!applicationId || !key || !onlyFor) {
    throw new Error(
      'Invalid environment configuration:\n  - ENABLE_BANKING_APPLICATION_ID / ENABLE_BANKING_PRIVATE_KEY / ENABLE_BANKING_USER_EMAIL: set all three or none',
    )
  }
  const privateKey = Buffer.from(key, 'base64').toString('utf8')
  return [
    {
      connector: new EnableBankingConnector({ applicationId, privateKey }),
      onlyFor,
    },
  ]
}
