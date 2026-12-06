import { Injectable, type OnModuleInit } from '@nestjs/common'
import { and, asc, eq, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm'
import { DatabaseService } from '#/database/database.service'
import { TextLockedError } from '#/common/encryption/user-text'
import {
  contactLinksTable,
  contactsTable,
  friendNoticesTable,
  sharedClaimsTable,
  usersTable,
} from '#/database/schema'
import type { FriendNoticeKind } from '#/database/schema/domain-enums'
import type { NotificationMessage } from './notification-kinds'
import { isSafeNotificationText } from './notification-text'
import { NotificationsService } from './notifications.service'

/** The notification kind (Réglages › Notifications) of each notice. */
export const NOTICE_NOTIFICATION_KIND: Record<FriendNoticeKind, string> = {
  link_requested: 'link_requested',
  link_accepted: 'link_requested',
  invitation_accepted: 'invitation_accepted',
  shared_expense_added: 'shared_expense_added',
  shared_expense_disputed: 'shared_expense_added',
  friend_repaid: 'friend_repaid',
  shared_budget_invited: 'shared_budget_changed',
  shared_budget_joined: 'shared_budget_changed',
  shared_budget_left: 'shared_budget_changed',
}

/** The kinds about a claim: several from one person go as one. */
const CLAIM_KINDS: readonly FriendNoticeKind[] = [
  'shared_expense_added',
  'shared_expense_disputed',
  'friend_repaid',
]

const MAX_NAME = 40
const MAX_LINES = 3
const MAX_LINE = 44
const MAX_BODY = 160
const SHORT_DATE = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})

/** A claim as its notification shows it: its title and day, no amount. */
export interface NoticeClaim {
  title: string
  bookedOn: string
  /** Repaid in full by the one who owed it (`friend_repaid`). */
  fullyRepaid?: boolean
}

/** What a notice's message is written from. */
export interface NoticeFacts {
  kind: FriendNoticeKind
  /** The recipient's own name for the other person, else theirs. */
  name: string | null
  /** The recipient's contact for them, for the link to their page. */
  contactId: string | null
  /** The claims, for the kinds about claims (oldest first). */
  claims: NoticeClaim[]
}

/**
 * Tells the current owner what a linked friend did (#580): a link asked or
 * accepted, an invitation accepted, an expense to share added or contested,
 * a repayment, a shared budget offered, joined or left. The database writes
 * the notices as the one who acted (`friend_notices`, its triggers); this
 * reads those addressed to the owner, in their own session, notifies
 * through `NotificationsService` and marks them told. Several notices of
 * one kind about claims from one person go as one notification. Never an
 * amount (the owner's « Sans montant », 2026-12-04).
 */
@Injectable()
export class FriendNoticesService implements OnModuleInit {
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

  /** The notices addressed to the current owner and not told yet. */
  async deliver(now: Date = new Date()): Promise<void> {
    const n = friendNoticesTable
    const notices = await this.db
      .select()
      .from(n)
      .where(and(isNull(n.notifiedAt), sql`${n.toUserId} = app_user_id()`))
      .orderBy(asc(n.createdAt), asc(n.id))
    if (notices.length === 0) return
    // One group per kind and person for claims, one per notice otherwise.
    const groups = new Map<string, typeof notices>()
    for (const notice of notices) {
      const key = CLAIM_KINDS.includes(notice.kind)
        ? `${notice.kind}:${notice.fromUserId}`
        : notice.id
      groups.set(key, [...(groups.get(key) ?? []), notice])
    }
    for (const group of groups.values()) {
      const [first] = group
      const facts = await this.facts(first, group)
      await this.notifications.notify(
        NOTICE_NOTIFICATION_KIND[first.kind],
        noticeMessage(facts),
        now,
      )
      await this.db
        .update(n)
        .set({ notifiedAt: now })
        .where(
          inArray(
            n.id,
            group.map((notice) => notice.id),
          ),
        )
    }
  }

  private async facts(
    notice: typeof friendNoticesTable.$inferSelect,
    group: (typeof friendNoticesTable.$inferSelect)[],
  ): Promise<NoticeFacts> {
    const contactId =
      notice.kind === 'link_requested'
        ? null
        : notice.linkId
          ? await this.myContactOnLink(notice.linkId)
          : await this.myContactFor(notice.fromUserId)
    const name = contactId
      ? await this.contactName(contactId)
      : await this.userName(notice.fromUserId)
    const claimIds = group
      .map((item) => item.claimId)
      .filter((id): id is string => id !== null)
    const claims =
      claimIds.length === 0
        ? []
        : await this.db
            .select({
              title: sharedClaimsTable.title,
              bookedOn: sharedClaimsTable.bookedOn,
              fullyRepaid: sql<boolean>`${sharedClaimsTable.toRepaidCents} + ${sharedClaimsTable.fromForgivenCents} >= ${sharedClaimsTable.amountCents}`,
            })
            .from(sharedClaimsTable)
            .where(inArray(sharedClaimsTable.id, claimIds))
            .orderBy(asc(sharedClaimsTable.bookedOn), asc(sharedClaimsTable.id))
    return { kind: notice.kind, name, contactId, claims }
  }

  /** The owner's contact on one of their links (either side). */
  private async myContactOnLink(linkId: string): Promise<string | null> {
    const l = contactLinksTable
    const [row] = await this.db
      .select({
        contactId: sql<
          string | null
        >`case when ${l.fromUserId} = app_user_id() then ${l.fromContactId} else ${l.toContactId} end`,
      })
      .from(l)
      .where(eq(l.id, linkId))
    return row?.contactId ?? null
  }

  /** The owner's contact for another user, through their accepted link. */
  private async myContactFor(userId: string): Promise<string | null> {
    const l = contactLinksTable
    const [row] = await this.db
      .select({
        contactId: sql<
          string | null
        >`case when ${l.fromUserId} = app_user_id() then ${l.fromContactId} else ${l.toContactId} end`,
      })
      .from(l)
      .where(
        and(
          isNotNull(l.acceptedAt),
          or(
            and(sql`${l.fromUserId} = app_user_id()`, eq(l.toUserId, userId)),
            and(sql`${l.toUserId} = app_user_id()`, eq(l.fromUserId, userId)),
          ),
        ),
      )
      .limit(1)
    return row?.contactId ?? null
  }

  /** Null too outside a session, when the name is under the key (#746). */
  private async contactName(contactId: string): Promise<string | null> {
    return this.db
      .select({ name: contactsTable.name })
      .from(contactsTable)
      .where(eq(contactsTable.id, contactId))
      .then(
        ([row]) => row?.name ?? null,
        (error: unknown) => {
          if (error instanceof TextLockedError) return null
          throw error
        },
      )
  }

  private async userName(userId: string): Promise<string | null> {
    const [row] = await this.db
      .select({ name: usersTable.name })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
    return row?.name ?? null
  }
}

/** A name a locked screen may show, or null. */
function shownName(name: string | null): string | null {
  const trimmed = name?.trim()
  return trimmed &&
    trimmed.length <= MAX_NAME &&
    isSafeNotificationText(trimmed)
    ? trimmed
    : null
}

/** The claims as lines « Title · 21 nov. », at most three and « et N autres ». */
function claimLines(claims: NoticeClaim[]): string | undefined {
  const lines = claims
    .map((claim) => {
      const day = SHORT_DATE.format(new Date(`${claim.bookedOn}T00:00:00Z`))
      const text = claim.title.trim()
      const short =
        text.length > MAX_LINE ? `${text.slice(0, MAX_LINE - 1)}…` : text
      return `${short} · ${day}`
    })
    .filter(isSafeNotificationText)
  const shown: string[] = []
  for (const line of lines) {
    const next = [...shown, line].join('\n')
    if (shown.length === MAX_LINES || next.length > MAX_BODY - 14) break
    shown.push(line)
  }
  const more = lines.length - shown.length
  if (more > 0) shown.push(more === 1 ? 'et 1 autre' : `et ${more} autres`)
  return shown.length > 0 ? shown.join('\n') : undefined
}

/**
 * The notification of a notice: who (the recipient's own name for them),
 * what, and the claims' titles and days; never an amount. A name or a
 * title that looks like an amount or a number is left out.
 */
export function noticeMessage(facts: NoticeFacts): NotificationMessage {
  const name = shownName(facts.name)
  const owed = facts.contactId ? `/owed/${facts.contactId}` : '/owed'
  const count = facts.claims.length
  const many = count > 1
  const lines = claimLines(facts.claims)
  const message = (
    title: string,
    fallback: string,
    url: string,
    body?: string,
  ): NotificationMessage => ({
    title: name ? title : fallback,
    ...(body ? { body } : {}),
    url,
  })
  switch (facts.kind) {
    case 'link_requested':
      return message(
        `${name} veut te relier dans Capi`,
        'Demande de lien',
        '/owed',
        'À accepter dans Dépenses partagées',
      )
    case 'link_accepted':
      return message(
        `${name} a accepté ton lien`,
        'Lien accepté',
        owed,
        'Vous pouvez partager vos dépenses',
      )
    case 'invitation_accepted':
      return message(
        `${name} a rejoint Capi`,
        'Invitation acceptée',
        owed,
        'Ton lien attend sa réponse',
      )
    case 'shared_expense_added':
      return message(
        many
          ? `${name} a ajouté ${count} dépenses à partager`
          : `${name} a ajouté une dépense à partager`,
        many ? 'Nouvelles dépenses partagées' : 'Nouvelle dépense partagée',
        owed,
        lines,
      )
    case 'shared_expense_disputed':
      return message(
        many
          ? `${name} a contesté ${count} dépenses`
          : `${name} a contesté une dépense`,
        many ? 'Dépenses contestées' : 'Dépense contestée',
        owed,
        lines,
      )
    case 'friend_repaid': {
      const partly = facts.claims.some((claim) => !claim.fullyRepaid)
      return message(
        partly ? `${name} t’a remboursé une partie` : `${name} t’a remboursé`,
        'Remboursement reçu',
        owed,
        lines,
      )
    }
    case 'shared_budget_invited':
      return message(
        `${name} t’invite à un budget partagé`,
        'Invitation à un budget partagé',
        '/budget',
        'À rejoindre dans Budget',
      )
    case 'shared_budget_joined':
      return message(
        `${name} a rejoint ton budget partagé`,
        'Budget partagé rejoint',
        '/budget',
      )
    case 'shared_budget_left':
      return message(
        `${name} a quitté votre budget partagé`,
        'Budget partagé quitté',
        '/budget',
        'Le budget et son historique restent chez toi',
      )
  }
}
