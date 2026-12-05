import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common'
import {
  type AuthenticationResponseJSON,
  generateAuthenticationOptions,
  generateRegistrationOptions,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server'
import { and, asc, count, eq, lt } from 'drizzle-orm'
import { AUTH_ERRORS } from '#/auth/auth.constants'
import { assertFreshSession } from '#/auth/guards/fresh-auth.guard'
import type { RequestUser } from '#/auth/request-user'
import { env } from '#/config/env'
import { SecurityEvents } from '#/auth/security-events'
import { DatabaseService } from '#/database/database.service'
import { PRF_INPUT } from '#/common/encryption/user-keys'
import { usersTable } from '#/user/user.schema'
import {
  DEFAULT_PASSKEY_NAME,
  MAX_PASSKEYS,
  PASSKEY_ERRORS,
  WEBAUTHN_CEREMONY_TIMEOUT_MS,
  WEBAUTHN_CHALLENGE_TTL_MS,
  WEBAUTHN_RP_NAME,
} from './passkeys.constants'
import {
  type WebauthnChallengePurpose,
  type WebauthnCredential,
  webauthnChallengesTable,
  webauthnCredentialsTable,
} from './passkeys.schema'

/** What the profile shows of a passkey: never its credential id or public key. */
export interface PasskeyView {
  id: string
  name: string
  deviceType: string
  backedUp: boolean
  createdAt: string
  lastUsedAt: string | null
}

/** A creation response checked by `verifyCreation`, not saved yet. */
export interface VerifiedPasskey {
  info: NonNullable<
    Awaited<ReturnType<typeof verifyRegistrationResponse>>['registrationInfo']
  >
  transports: string[]
}

/** The database, or a transaction of it. */
type Executor = Pick<DatabaseService['db'], 'insert'>

export interface RelyingParty {
  rpId: string
  /** `APP_URL`'s origin, and the admin host's when set (`ADMIN_APP_URL`, #568). */
  origins: string[]
}

/** WebAuthn user handle: the user id's UTF-8 bytes. */
const userHandleBytes = (userId: string) =>
  new Uint8Array(Buffer.from(userId, 'utf8'))

/**
 * The challenge a browser response answers, read from its client data. Any
 * malformed input yields null (the caller refuses it as an invalid challenge).
 */
export function readChallenge(response: unknown): string | null {
  try {
    const clientDataJSON = (
      response as { response?: { clientDataJSON?: unknown } }
    ).response?.clientDataJSON
    if (typeof clientDataJSON !== 'string') return null
    const clientData = JSON.parse(
      Buffer.from(clientDataJSON, 'base64url').toString('utf8'),
    ) as { challenge?: unknown }
    return typeof clientData.challenge === 'string' &&
      clientData.challenge.length > 0 &&
      clientData.challenge.length <= 255
      ? clientData.challenge
      : null
  } catch {
    return null
  }
}

function toView(row: WebauthnCredential): PasskeyView {
  return {
    id: row.id,
    name: row.name,
    deviceType: row.deviceType,
    backedUp: row.backedUp,
    createdAt: row.createdAt.toISOString(),
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
  }
}

/**
 * Passkeys (WebAuthn) for the single owner: registration from the profile
 * (fresh session only), sign-in with a discoverable credential, list, rename
 * and revoke. Challenges are stored server-side, single use, short-lived.
 *
 * Library errors are never logged nor passed through: they can quote the
 * challenge or the credential. Callers get a fixed message.
 */
@Injectable()
export class PasskeysService {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Optional()
    @Inject(SecurityEvents)
    private readonly security?: SecurityEvents,
  ) {}

  /** Relying party id and expected origins, from `WEBAUTHN_*`, `APP_URL` and `ADMIN_APP_URL`. */
  private relyingParty(): RelyingParty {
    return env.webauthn
  }

  private async storeChallenge(
    purpose: WebauthnChallengePurpose,
    challenge: string,
    userId: string | null,
    now: Date,
  ): Promise<void> {
    // Keeps the table small: expired challenges can never be used anyway.
    await this.db.db
      .delete(webauthnChallengesTable)
      .where(lt(webauthnChallengesTable.expiresAt, now))
    await this.db.db.insert(webauthnChallengesTable).values({
      purpose,
      challenge,
      userId,
      expiresAt: new Date(now.getTime() + WEBAUTHN_CHALLENGE_TTL_MS),
    })
  }

  /**
   * Deletes the challenge the response answers and returns it when it was
   * issued for this purpose (and user) and has not expired. Deleting first
   * makes it single use, even when the verification then fails. Refused:
   * 401 for a sign-in, 400 for a registration (the session itself is fine,
   * so the web client must not try to refresh it).
   */
  private async consumeChallenge(
    response: unknown,
    purpose: WebauthnChallengePurpose,
    userId: string | null,
    now: Date,
  ): Promise<string> {
    const refuse = () =>
      purpose === 'registration'
        ? new BadRequestException(PASSKEY_ERRORS.INVALID_CHALLENGE)
        : new UnauthorizedException(PASSKEY_ERRORS.INVALID_CHALLENGE)
    const challenge = readChallenge(response)
    if (!challenge) throw refuse()
    const [row] = await this.db.db
      .delete(webauthnChallengesTable)
      .where(
        and(
          eq(webauthnChallengesTable.challenge, challenge),
          eq(webauthnChallengesTable.purpose, purpose),
        ),
      )
      .returning()
    if (!row || row.expiresAt <= now || (userId && row.userId !== userId)) {
      throw refuse()
    }
    return row.challenge
  }

  async registrationOptions(
    user: RequestUser,
    now = new Date(),
  ): Promise<PublicKeyCredentialCreationOptionsJSON> {
    assertFreshSession(user, now)
    return this.creationOptions(user.sub, now)
  }

  /**
   * Options to create a passkey for `userId`, the challenge stored for that
   * user. Called for the signed-in user (above) and for an invited one
   * finishing their sign-up (#546, the invitation code checked first).
   */
  async creationOptions(
    userId: string,
    now = new Date(),
  ): Promise<PublicKeyCredentialCreationOptionsJSON> {
    const [owner] = await this.db.db
      .select({ email: usersTable.email, name: usersTable.name })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
    if (!owner) throw new UnauthorizedException(AUTH_ERRORS.USER_NOT_FOUND)

    const existing = await this.db.db
      .select({
        credentialId: webauthnCredentialsTable.credentialId,
        transports: webauthnCredentialsTable.transports,
      })
      .from(webauthnCredentialsTable)
      .where(eq(webauthnCredentialsTable.userId, userId))
    if (existing.length >= MAX_PASSKEYS) {
      throw new BadRequestException(PASSKEY_ERRORS.TOO_MANY)
    }

    const { rpId } = this.relyingParty()
    const options = await generateRegistrationOptions({
      rpName: WEBAUTHN_RP_NAME,
      rpID: rpId,
      userName: owner.email,
      userDisplayName: owner.name,
      userID: userHandleBytes(userId),
      timeout: WEBAUTHN_CEREMONY_TIMEOUT_MS,
      attestationType: 'none',
      // The same authenticator can't be registered twice.
      excludeCredentials: existing.map((row) => ({
        id: row.credentialId,
        transports: row.transports,
      })),
      // Discoverable (sign-in without typing the email), with Face ID / Touch ID.
      authenticatorSelection: {
        residentKey: 'required',
        userVerification: 'required',
      },
      // A PRF output, where the browser gives one, opens the data key (#745).
      extensions: { prf: { eval: { first: PRF_INPUT } } } as never,
    })
    await this.storeChallenge('registration', options.challenge, userId, now)
    return options
  }

  async register(
    user: RequestUser,
    response: RegistrationResponseJSON,
    name: string | undefined,
    now = new Date(),
  ): Promise<PasskeyView> {
    assertFreshSession(user, now)
    const verified = await this.verifyCreation(user.sub, response, now)

    const [{ total }] = await this.db.db
      .select({ total: count() })
      .from(webauthnCredentialsTable)
      .where(eq(webauthnCredentialsTable.userId, user.sub))
    if (total >= MAX_PASSKEYS)
      throw new BadRequestException(PASSKEY_ERRORS.TOO_MANY)

    const stored = await this.storeCredential(
      this.db.db,
      user.sub,
      verified,
      name,
    )
    this.security?.emit(user.sub, { kind: 'passkey_added' })
    return stored
  }

  /**
   * Checks a creation response against the challenge stored for `userId`
   * (spent whatever the outcome). Nothing is written: `storeCredential`
   * does it, in the caller's transaction when it has one.
   */
  async verifyCreation(
    userId: string,
    response: RegistrationResponseJSON,
    now = new Date(),
  ): Promise<VerifiedPasskey> {
    const expectedChallenge = await this.consumeChallenge(
      response,
      'registration',
      userId,
      now,
    )
    const { rpId, origins } = this.relyingParty()
    let verification: Awaited<ReturnType<typeof verifyRegistrationResponse>>
    try {
      verification = await verifyRegistrationResponse({
        response,
        expectedChallenge,
        expectedOrigin: origins,
        expectedRPID: rpId,
        requireUserVerification: true,
      })
    } catch {
      throw new BadRequestException(PASSKEY_ERRORS.REGISTRATION_FAILED)
    }
    if (!verification.verified) {
      throw new BadRequestException(PASSKEY_ERRORS.REGISTRATION_FAILED)
    }
    return {
      info: verification.registrationInfo,
      transports: response.response.transports ?? [],
    }
  }

  /** Saves a verified passkey for `userId` with `executor` (a transaction or the db). */
  async storeCredential(
    executor: Executor,
    userId: string,
    { info, transports }: VerifiedPasskey,
    name: string | undefined,
  ): Promise<PasskeyView> {
    const { credential, credentialDeviceType, credentialBackedUp } = info
    const [row] = await executor
      .insert(webauthnCredentialsTable)
      .values({
        userId,
        credentialId: credential.id,
        publicKey: Buffer.from(credential.publicKey).toString('base64url'),
        counter: credential.counter,
        transports: credential.transports ?? transports,
        deviceType: credentialDeviceType,
        backedUp: credentialBackedUp,
        name: name?.trim() || DEFAULT_PASSKEY_NAME,
      })
      .onConflictDoNothing({ target: webauthnCredentialsTable.credentialId })
      .returning()
    if (!row) throw new BadRequestException(PASSKEY_ERRORS.ALREADY_REGISTERED)
    return toView(row)
  }

  /**
   * Public: options for a discoverable-credential sign-in (no email needed).
   * With `forUser`, a check of the signed-in user's own passkeys (`allow`,
   * credential ids), its challenge stored for them (#745: letting a passkey
   * open the data key). Both ask for the PRF output.
   */
  async authenticationOptions(
    now = new Date(),
    forUser?: { userId: string; allow: string[] },
  ): Promise<PublicKeyCredentialRequestOptionsJSON> {
    const options = await generateAuthenticationOptions({
      rpID: this.relyingParty().rpId,
      userVerification: 'required',
      timeout: WEBAUTHN_CEREMONY_TIMEOUT_MS,
      allowCredentials: forUser?.allow.map((id) => ({ id })),
      extensions: { prf: { eval: { first: PRF_INPUT } } } as never,
    })
    await this.storeChallenge(
      'authentication',
      options.challenge,
      forUser?.userId ?? null,
      now,
    )
    return options
  }

  /**
   * Verifies a sign-in response and returns the user it signs in. A revoked
   * passkey is deleted, so it is unknown here; any failure is the same 401.
   */
  async authenticate(
    response: AuthenticationResponseJSON,
    now = new Date(),
  ): Promise<string> {
    return (await this.authenticateCredential(response, now)).userId
  }

  /**
   * `authenticate`, also naming the passkey (row id) that answered. With
   * `forUser`, the challenge must be one issued to that user and the
   * passkey theirs.
   */
  async authenticateCredential(
    response: AuthenticationResponseJSON,
    now = new Date(),
    forUser: string | null = null,
  ): Promise<{ userId: string; passkeyId: string }> {
    const expectedChallenge = await this.consumeChallenge(
      response,
      'authentication',
      forUser,
      now,
    )
    const fail = () =>
      new UnauthorizedException(PASSKEY_ERRORS.AUTHENTICATION_FAILED)
    if (typeof response.id !== 'string' || response.id.length > 1024)
      throw fail()

    const [stored] = await this.db.db
      .select()
      .from(webauthnCredentialsTable)
      .where(eq(webauthnCredentialsTable.credentialId, response.id))
    if (!stored || (forUser && stored.userId !== forUser)) throw fail()
    const userHandle = response.response?.userHandle
    if (
      userHandle &&
      userHandle !==
        Buffer.from(userHandleBytes(stored.userId)).toString('base64url')
    ) {
      throw fail()
    }

    const { rpId, origins } = this.relyingParty()
    let verification: Awaited<ReturnType<typeof verifyAuthenticationResponse>>
    try {
      verification = await verifyAuthenticationResponse({
        response,
        expectedChallenge,
        expectedOrigin: origins,
        expectedRPID: rpId,
        requireUserVerification: true,
        credential: {
          id: stored.credentialId,
          publicKey: new Uint8Array(Buffer.from(stored.publicKey, 'base64url')),
          counter: stored.counter,
          transports: stored.transports,
        },
      })
    } catch {
      throw fail()
    }
    if (!verification.verified) throw fail()

    await this.db.db
      .update(webauthnCredentialsTable)
      .set({
        counter: verification.authenticationInfo.newCounter,
        backedUp: verification.authenticationInfo.credentialBackedUp,
        lastUsedAt: now,
      })
      .where(eq(webauthnCredentialsTable.id, stored.id))
    return { userId: stored.userId, passkeyId: stored.id }
  }

  async list(userId: string): Promise<PasskeyView[]> {
    const rows = await this.db.db
      .select()
      .from(webauthnCredentialsTable)
      .where(eq(webauthnCredentialsTable.userId, userId))
      .orderBy(asc(webauthnCredentialsTable.createdAt))
    return rows.map(toView)
  }

  async rename(userId: string, id: string, name: string): Promise<PasskeyView> {
    const [row] = await this.db.db
      .update(webauthnCredentialsTable)
      .set({ name: name.trim() || DEFAULT_PASSKEY_NAME })
      .where(
        and(
          eq(webauthnCredentialsTable.id, id),
          eq(webauthnCredentialsTable.userId, userId),
        ),
      )
      .returning()
    if (!row) throw new NotFoundException(PASSKEY_ERRORS.NOT_FOUND)
    return toView(row)
  }

  /** Revokes a passkey: the row is deleted, so it can never sign in again. */
  async remove(userId: string, id: string): Promise<void> {
    const deleted = await this.db.db
      .delete(webauthnCredentialsTable)
      .where(
        and(
          eq(webauthnCredentialsTable.id, id),
          eq(webauthnCredentialsTable.userId, userId),
        ),
      )
      .returning({ id: webauthnCredentialsTable.id })
    if (deleted.length === 0)
      throw new NotFoundException(PASSKEY_ERRORS.NOT_FOUND)
    this.security?.emit(userId, { kind: 'passkey_removed' })
  }
}
