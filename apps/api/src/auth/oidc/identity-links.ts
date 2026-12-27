import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common'
import { and, eq } from 'drizzle-orm'
import { SecurityEvents } from '#/auth/security-events'
import { DatabaseService } from '#/database/database.service'
import {
  type CallbackOutcome,
  challengeOf,
  type FlowClaims,
  OIDC_LINK_TTL_SECONDS,
  randomToken,
  sameText,
  uniqueViolation,
} from './flow'
import { type OidcProvider, userIdentitiesTable } from './oidc.schema'

export interface LinkedIdentity {
  provider: OidcProvider
  linkedAt: Date
  lastUsedAt: Date | null
}

/** A Google account the phone app came back with, waiting for its session. */
interface PendingLink {
  provider: OidcProvider
  subjectKey: string
  /** The SHA-256 of the secret the app keeps. */
  app: string
  until: number
}

/** As many links may wait at once: each one costs a real trip to the provider. */
const PENDING_LINKS_MAX = 1000

/**
 * The outside accounts linked to an account (#896): listing, linking,
 * unlinking, and the phone app's link (#1520), which is written by the
 * app's own session and never from the provider's page.
 */
@Injectable()
export class IdentityLinks {
  private readonly logger = new Logger(IdentityLinks.name)
  /** The phone app's links between the provider and the app, by step (one API instance). */
  private readonly pending = new Map<string, PendingLink>()

  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Optional()
    @Inject(SecurityEvents)
    private readonly security?: SecurityEvents,
  ) {}

  async list(userId: string): Promise<LinkedIdentity[]> {
    const rows = await this.db.db
      .select({
        provider: userIdentitiesTable.provider,
        linkedAt: userIdentitiesTable.createdAt,
        lastUsedAt: userIdentitiesTable.lastUsedAt,
      })
      .from(userIdentitiesTable)
      .where(eq(userIdentitiesTable.userId, userId))
    return rows
  }

  async unlink(userId: string, provider: OidcProvider): Promise<void> {
    const removed = await this.db.db
      .delete(userIdentitiesTable)
      .where(
        and(
          eq(userIdentitiesTable.userId, userId),
          eq(userIdentitiesTable.provider, provider),
        ),
      )
      .returning({ id: userIdentitiesTable.id })
    if (removed.length === 0) throw new NotFoundException()
    this.security?.emit(userId, { kind: 'google_unlinked' })
  }

  /**
   * Back from the provider with who is there, to link: the web's trip
   * links the account that started it; the phone app's only gets a step.
   * Null when the trip does not say for whom.
   */
  async afterProvider(
    flow: FlowClaims,
    subjectKey: string,
  ): Promise<CallbackOutcome | null> {
    if (flow.intent === 'app_link' && flow.app)
      return {
        kind: 'link_step',
        step: this.keep(flow.provider, subjectKey, flow.app),
      }
    if (flow.intent === 'link' && flow.uid)
      return this.link(flow.uid, flow.provider, subjectKey)
    return null
  }

  /**
   * The phone app finishes its link (#1520), with its own session: the step
   * it came back from the provider with and the secret it started with. A
   * step links once, and only for the app that holds the secret; whoever
   * else caught the address has nothing.
   */
  async finishFromApp(
    userId: string,
    provider: OidcProvider,
    { step, verifier }: { step: string; verifier: string },
  ): Promise<void> {
    const pending = this.pending.get(step)
    if (
      !pending ||
      pending.until <= Date.now() ||
      pending.provider !== provider ||
      !sameText(pending.app, challengeOf(verifier))
    ) {
      this.logger.warn('Outside link refused: step')
      throw new BadRequestException('Link step expired')
    }
    this.pending.delete(step)
    const outcome = await this.link(userId, provider, pending.subjectKey)
    if (outcome.kind === 'taken')
      throw new ConflictException('Already linked to another account')
    if (outcome.kind !== 'linked') throw new ForbiddenException('Link refused')
  }

  /**
   * The Google account stays here, in memory, until the app that started
   * the trip comes for it: the address carries a random step and nothing of
   * the account.
   */
  private keep(provider: OidcProvider, subjectKey: string, app: string) {
    const now = Date.now()
    for (const [old, { until }] of this.pending)
      if (until <= now) this.pending.delete(old)
    // The oldest goes first: a Map keeps the order things were put in.
    while (this.pending.size >= PENDING_LINKS_MAX) {
      const oldest = this.pending.keys().next().value
      if (oldest === undefined) break
      this.pending.delete(oldest)
    }
    const step = randomToken()
    this.pending.set(step, {
      provider,
      subjectKey,
      app,
      until: now + OIDC_LINK_TTL_SECONDS * 1000,
    })
    return step
  }

  private async link(
    userId: string,
    provider: OidcProvider,
    subjectKey: string,
  ): Promise<CallbackOutcome> {
    try {
      await this.db.db
        .insert(userIdentitiesTable)
        .values({ userId, provider, subjectKey })
        // Linked again (another Google account, or the same): the new one wins.
        .onConflictDoUpdate({
          target: [userIdentitiesTable.userId, userIdentitiesTable.provider],
          set: { subjectKey, lastUsedAt: null, createdAt: new Date() },
        })
    } catch (error) {
      if (uniqueViolation(error) !== null) return { kind: 'taken' }
      // The database refuses an admin (ADR 0012) or an unfinished invitation.
      this.logger.warn('Outside sign-in refused: link refused')
      return { kind: 'failed', intent: 'link' }
    }
    this.security?.emit(userId, { kind: 'google_linked' })
    return { kind: 'linked' }
  }
}
