import {
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  type OnModuleInit,
} from '@nestjs/common'
import { and, asc, desc, eq, isNull, ne, or, sql } from 'drizzle-orm'
import { DatabaseService } from '#/database/database.service'
import { claimsOf, remainingCents } from './claim-titles'
import { TextLockedError } from '#/common/encryption/user-text'
import {
  contactLinksTable,
  contactsTable,
  repaymentRequestsTable,
  sharedClaimsTable,
  usersTable,
} from '#/database/schema'
import type { NotificationMessage } from '#/notifications/notification-kinds'
import {
  claimLines,
  isSafeNotificationText,
} from '#/notifications/notification-text'
import { NotificationsService } from '#/notifications/notifications.service'
import { REPAYMENT_REQUEST_EVERY_DAYS } from './linked.schema'
import type { RepaymentRequestStatusDto } from './repayment-requests.dto'
import { DAY_MS } from '#/common/durations'

/** Answered (429) when the last request is less than 7 days old. */
export const TOO_SOON_MESSAGE = 'One repayment request every 7 days'
/** Answered (409) when the person owes nothing that can be asked. */
export const NOTHING_TO_ASK_MESSAGE = 'Nothing to ask for'

/**
 * « Demander » on a linked person's page (#580, the owner's « A · Sur la
 * personne »): the one it is owed to asks the other to repay their open
 * shared claims, at most once every 7 days (`repayment_requests`, checked
 * by the database too). The one asked is told in their own session, as a
 * `repayment_requested` notification through `NotificationsService`: their
 * name for the asker and the claims' titles and days, never an amount (the
 * owner's « Sans montant », 2026-12-04).
 */
@Injectable()
export class RepaymentRequestsService implements OnModuleInit {
  constructor(
    private readonly database: DatabaseService,
    private readonly notifications: NotificationsService,
  ) {}

  onModuleInit(): void {
    this.notifications.registerInbox((now) => this.deliver(now))
    // A notice about shared claims names them (#561, #1150).
    this.notifications.notices.registerClaims(claimsOf)
  }

  private get db() {
    return this.database.db
  }

  /** What can be asked of the person behind `contactId`, and when. */
  async status(
    contactId: string,
    now: Date = new Date(),
  ): Promise<RepaymentRequestStatusDto> {
    const link = await this.linkOf(contactId)
    if (!link) return { claims: [], lastRequestedAt: null, nextAllowedAt: null }
    const claims = await this.openClaims(link)
    const [last] = await this.db
      .select({ at: repaymentRequestsTable.createdAt })
      .from(repaymentRequestsTable)
      .where(
        and(
          eq(repaymentRequestsTable.linkId, link.id),
          eq(repaymentRequestsTable.fromUserId, link.me),
        ),
      )
      .orderBy(desc(repaymentRequestsTable.createdAt))
      .limit(1)
    const next = last
      ? new Date(last.at.getTime() + REPAYMENT_REQUEST_EVERY_DAYS * DAY_MS)
      : null
    return {
      claims,
      lastRequestedAt: last ? last.at.toISOString() : null,
      nextAllowedAt:
        next && next.getTime() > now.getTime() ? next.toISOString() : null,
    }
  }

  /** Asks the person behind `contactId` to repay what they still owe. */
  async request(
    contactId: string,
    now: Date = new Date(),
  ): Promise<RepaymentRequestStatusDto> {
    const link = await this.linkOf(contactId)
    if (!link) throw new ConflictException(NOTHING_TO_ASK_MESSAGE)
    // Two taps at once: the second waits here, then reads the first's
    // request and answers 429 (#1748). The lock is the trigger's own.
    await this.db.execute(
      sql`select pg_advisory_xact_lock(hashtext('repayment_requests:' || ${link.id}::text))`,
    )
    const before = await this.status(contactId, now)
    if (before.nextAllowedAt) {
      throw new HttpException(TOO_SOON_MESSAGE, HttpStatus.TOO_MANY_REQUESTS)
    }
    if (before.claims.length === 0) {
      throw new ConflictException(NOTHING_TO_ASK_MESSAGE)
    }
    await this.db.insert(repaymentRequestsTable).values({
      linkId: link.id,
      toUserId: link.other,
      claimIds: before.claims.slice(0, 100).map((c) => c.id),
    })
    return this.status(contactId, now)
  }

  /**
   * The requests addressed to the current owner and not told yet: one
   * notification each, then marked told (by them, in their session).
   */
  async deliver(now: Date = new Date()): Promise<void> {
    const r = repaymentRequestsTable
    const l = contactLinksTable
    const rows = await this.db
      .select({
        id: r.id,
        fromUserId: r.fromUserId,
        claimIds: r.claimIds,
        contactId: sql<string>`case when ${l.fromUserId} = ${r.toUserId} then ${l.fromContactId} else ${l.toContactId} end`,
      })
      .from(r)
      .innerJoin(l, eq(l.id, r.linkId))
      .where(and(isNull(r.notifiedAt), sql`${r.toUserId} = app_user_id()`))
      .orderBy(asc(r.createdAt))
    for (const row of rows) {
      // Outside a session the contact's name may be under the user's key
      // (#746): the asker's own account name then.
      const contactName = await this.db
        .select({ name: contactsTable.name })
        .from(contactsTable)
        .where(eq(contactsTable.id, row.contactId))
        .then(
          ([contact]) => contact?.name ?? null,
          (error: unknown) => {
            if (error instanceof TextLockedError) return null
            throw error
          },
        )
      const name = contactName ?? (await this.accountName(row.fromUserId))
      const claims = await claimsOf(this.db, row.claimIds)
      await this.notifications.notify(
        'repayment_requested',
        {
          ...repaymentMessage(name, row.contactId, claims),
          claimIds: row.claimIds,
        },
        now,
      )
      await this.db.update(r).set({ notifiedAt: now }).where(eq(r.id, row.id))
    }
  }

  private async accountName(userId: string): Promise<string | null> {
    const [user] = await this.db
      .select({ name: usersTable.name })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
    return user?.name ?? null
  }

  /** The accepted link behind one of the owner's contacts, if any. */
  private async linkOf(contactId: string) {
    const l = contactLinksTable
    const [link] = await this.db
      .select({
        id: l.id,
        me: sql<string>`app_user_id()`,
        other: sql<string>`case when ${l.fromUserId} = app_user_id() then ${l.toUserId} else ${l.fromUserId} end`,
      })
      .from(l)
      .where(
        and(
          sql`${l.acceptedAt} is not null`,
          or(
            and(
              eq(l.fromContactId, contactId),
              sql`${l.fromUserId} = app_user_id()`,
            ),
            and(
              eq(l.toContactId, contactId),
              sql`${l.toUserId} = app_user_id()`,
            ),
          ),
        ),
      )
    return link ?? null
  }

  /** The person's open shared claims owed to the owner, oldest first. */
  private async openClaims(link: { id: string; me: string }) {
    const c = sharedClaimsTable
    const rows = await this.db
      .select({
        id: c.id,
        title: c.title,
        bookedOn: c.bookedOn,
        remainingCents,
      })
      .from(c)
      .where(
        and(
          eq(c.linkId, link.id),
          eq(c.fromUserId, link.me),
          ne(c.state, 'disputed'),
          sql`${remainingCents} > 0`,
        ),
      )
      .orderBy(asc(c.bookedOn), asc(c.id))
    return rows.map((row) => ({
      ...row,
      remainingCents: Number(row.remainingCents),
    }))
  }
}

/**
 * The notification of a request: who asks (the recipient's own name for
 * them), the claims' titles and days, never an amount. A title that looks
 * like an amount or a number is left out.
 */
export function repaymentMessage(
  name: string | null,
  contactId: string,
  claims: { title: string; bookedOn: string }[],
): NotificationMessage {
  const asker = name?.trim()
  const title =
    asker && isSafeNotificationText(asker) && asker.length <= 40
      ? `${asker} te demande un remboursement`
      : 'Demande de remboursement'
  const body = claimLines(claims)
  return {
    title,
    ...(body ? { body } : {}),
    url: `/owed/${contactId}`,
  }
}
