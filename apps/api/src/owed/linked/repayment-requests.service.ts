import {
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  type OnModuleInit,
} from '@nestjs/common'
import { and, asc, desc, eq, inArray, isNull, ne, or, sql } from 'drizzle-orm'
import { DatabaseService } from '#/database/database.service'
import { TextLockedError } from '#/common/encryption/user-text'
import {
  contactLinksTable,
  contactsTable,
  repaymentRequestsTable,
  sharedClaimsTable,
} from '#/database/schema'
import type { NotificationMessage } from '#/notifications/notification-kinds'
import { isSafeNotificationText } from '#/notifications/notification-text'
import { NotificationsService } from '#/notifications/notifications.service'
import { REPAYMENT_REQUEST_EVERY_DAYS } from './linked.schema'
import type { RepaymentRequestStatusDto } from './repayment-requests.dto'

/** Answered (429) when the last request is less than 7 days old. */
export const TOO_SOON_MESSAGE = 'One repayment request every 7 days'
/** Answered (409) when the person owes nothing that can be asked. */
export const NOTHING_TO_ASK_MESSAGE = 'Nothing to ask for'

const DAY_MS = 86_400_000
/** Lines of the notification (its body holds 160 characters). */
const MAX_LINES = 3
const MAX_LINE = 44
const MAX_BODY = 160
const SHORT_DATE = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})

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
    const before = await this.status(contactId, now)
    if (before.nextAllowedAt) {
      throw new HttpException(TOO_SOON_MESSAGE, HttpStatus.TOO_MANY_REQUESTS)
    }
    if (before.claims.length === 0) {
      throw new ConflictException(NOTHING_TO_ASK_MESSAGE)
    }
    const link = (await this.linkOf(contactId))!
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
        claimIds: r.claimIds,
        contactId: sql<string>`case when ${l.fromUserId} = ${r.toUserId} then ${l.fromContactId} else ${l.toContactId} end`,
      })
      .from(r)
      .innerJoin(l, eq(l.id, r.linkId))
      .where(and(isNull(r.notifiedAt), sql`${r.toUserId} = app_user_id()`))
      .orderBy(asc(r.createdAt))
    for (const row of rows) {
      // Outside a session the name may be under the user's key (#746):
      // the message goes without it.
      const name = await this.db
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
      const claims = await this.db
        .select({
          title: sharedClaimsTable.title,
          bookedOn: sharedClaimsTable.bookedOn,
        })
        .from(sharedClaimsTable)
        .where(inArray(sharedClaimsTable.id, row.claimIds))
        .orderBy(asc(sharedClaimsTable.bookedOn), asc(sharedClaimsTable.id))
      await this.notifications.notify(
        'repayment_requested',
        repaymentMessage(name, row.contactId, claims),
        now,
      )
      await this.db.update(r).set({ notifiedAt: now }).where(eq(r.id, row.id))
    }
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
    const remaining = sql<number>`(${c.amountCents} - ${c.fromForgivenCents} - greatest(${c.fromRepaidCents}, ${c.toRepaidCents}))::bigint`
    const rows = await this.db
      .select({
        id: c.id,
        title: c.title,
        bookedOn: c.bookedOn,
        remainingCents: remaining,
      })
      .from(c)
      .where(
        and(
          eq(c.linkId, link.id),
          eq(c.fromUserId, link.me),
          ne(c.state, 'disputed'),
          sql`${remaining} > 0`,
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
  const lines = claims
    .map((claim) => {
      const day = SHORT_DATE.format(new Date(`${claim.bookedOn}T00:00:00Z`))
      const text = claim.title.trim()
      const short =
        text.length > MAX_LINE ? `${text.slice(0, MAX_LINE - 1)}…` : text
      return `${short} · ${day}`
    })
    .filter(isSafeNotificationText)
  // The queue holds 160 characters: room is kept for « et N autres ».
  const shown: string[] = []
  for (const line of lines) {
    const next = [...shown, line].join('\n')
    if (shown.length === MAX_LINES || next.length > MAX_BODY - 14) break
    shown.push(line)
  }
  const more = lines.length - shown.length
  if (more > 0) shown.push(more === 1 ? 'et 1 autre' : `et ${more} autres`)
  return {
    title,
    ...(shown.length > 0 ? { body: shown.join('\n') } : {}),
    url: `/owed/${contactId}`,
  }
}
