import crypto from 'node:crypto'
import { and, eq, inArray, isNull, notLike } from 'drizzle-orm'
import { env } from '#/config/env'
import type { DatabaseService } from '#/database/database.service'
import {
  RECOVERY_CODE_ALPHABET,
  RECOVERY_CODE_COUNT,
  RECOVERY_CODE_LENGTH,
} from './second-factor.constants'
import { recoveryCodesTable } from './second-factor.schema'

/** The recovery codes of the second step (#566): how they are made, kept and spent. */

type Db = DatabaseService['db']
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
type Executor = Db | Tx

const sha256 = (value: string) =>
  crypto.createHash('sha256').update(value).digest('hex')

/** Marks a recovery code kept under the server's key (see below). */
const KEYED_CODE_TAG = 'c0de'
/** Hex characters of `recovery_codes.code_hash` (its check constraint). */
const CODE_HASH_LENGTH = 64

/**
 * How a recovery code is kept (#1751, ASVS 2.6.2): an HMAC-SHA-256 under a
 * key of the server, which is not in the database, so a copy of the database
 * alone does not give the codes (a code is about 50 bits: its plain SHA-256
 * could be searched). The HMAC is taken over the SHA-256 kept until then, so
 * a code given before the change is moved without being known, and still
 * works. The column takes 64 hex characters and nothing else: a keyed value
 * is the tag `c0de` then the first 60 of the HMAC (240 bits), which is how
 * the two are told apart (a SHA-256 that starts with the tag, one in 65 536,
 * simply stays as it is and still works).
 */
function keyedRecoveryCode(legacyHash: string): string {
  const mac = crypto
    .createHmac('sha256', `${env.JWT_SECRET}:recovery-code`)
    .update(legacyHash)
    .digest('hex')
  return KEYED_CODE_TAG + mac.slice(0, CODE_HASH_LENGTH - KEYED_CODE_TAG.length)
}

/** What is stored for a code as the user types it. */
export const storedRecoveryCode = (code: string): string =>
  keyedRecoveryCode(sha256(normaliseRecoveryCode(code)))

/** `ABCDE-fghij`, `abcdefghij`, `abcde fghij` → `abcdefghij`. */
function normaliseRecoveryCode(code: string): string {
  return code.toLowerCase().replace(/[^a-z0-9]/g, '')
}

function newRecoveryCode(): string {
  const bytes = crypto.randomBytes(RECOVERY_CODE_LENGTH)
  let code = ''
  // 256 is not a multiple of the alphabet: redraw the bytes that would skew it.
  const limit = 256 - (256 % RECOVERY_CODE_ALPHABET.length)
  for (const byte of bytes) {
    if (byte >= limit) return newRecoveryCode()
    code += RECOVERY_CODE_ALPHABET[byte % RECOVERY_CODE_ALPHABET.length]
  }
  return `${code.slice(0, 5)}-${code.slice(5)}`
}

export async function acceptRecoveryCode(
  db: Executor,
  { userId, code, now }: { userId: string; code: string; now: Date },
): Promise<'recovery' | null> {
  const normalised = normaliseRecoveryCode(code)
  if (normalised.length !== RECOVERY_CODE_LENGTH) return null
  const legacy = sha256(normalised)
  const spent = await db
    .update(recoveryCodesTable)
    .set({ usedAt: now })
    .where(
      and(
        eq(recoveryCodesTable.userId, userId),
        // Kept under the server's key, or as before #1751 when its
        // account has not been through `keyRecoveryCodes` yet.
        inArray(recoveryCodesTable.codeHash, [
          keyedRecoveryCode(legacy),
          legacy,
        ]),
        isNull(recoveryCodesTable.usedAt),
      ),
    )
    .returning({ id: recoveryCodesTable.id })
  return spent.length > 0 ? 'recovery' : null
}

/**
 * Moves the account's unused codes kept as a plain SHA-256 (before #1751)
 * under the server's key: at its next sign-in that reaches the second
 * step, or when it opens its security settings. A code never changes
 * (trigger), so each row is replaced by its keyed twin. Never fails the
 * request: the old form still signs in.
 */
export async function keyRecoveryCodes(
  db: Executor,
  userId: string,
): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      const old = await tx
        .delete(recoveryCodesTable)
        .where(
          and(
            eq(recoveryCodesTable.userId, userId),
            isNull(recoveryCodesTable.usedAt),
            notLike(recoveryCodesTable.codeHash, `${KEYED_CODE_TAG}%`),
          ),
        )
        .returning({
          codeHash: recoveryCodesTable.codeHash,
          createdAt: recoveryCodesTable.createdAt,
        })
      if (old.length === 0) return
      await tx.insert(recoveryCodesTable).values(
        old.map(({ codeHash, createdAt }) => ({
          userId,
          codeHash: keyedRecoveryCode(codeHash),
          createdAt,
        })),
      )
    })
  } catch {
    // Tried again at the next sign-in; the codes work as they are.
  }
}

export async function writeRecoveryCodes(
  db: Executor,
  userId: string,
): Promise<string[]> {
  const codes = new Set<string>()
  while (codes.size < RECOVERY_CODE_COUNT) codes.add(newRecoveryCode())
  await db
    .delete(recoveryCodesTable)
    .where(eq(recoveryCodesTable.userId, userId))
  await db.insert(recoveryCodesTable).values(
    [...codes].map((code) => ({
      userId,
      codeHash: storedRecoveryCode(code),
    })),
  )
  return [...codes]
}
