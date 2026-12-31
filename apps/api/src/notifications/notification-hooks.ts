import type { DatabaseService } from '#/database/database.service'
import type { NotificationMessage } from './notification-kinds'

/**
 * What other domains plug into notifications (reminders, inboxes, notices),
 * so notifications never imports them (#1150).
 */

/** What a reminder's message is written from. */
export interface ReminderContext {
  /** Today, Europe/Paris, `YYYY-MM-DD`. */
  today: string
  now: Date
  /** « Seulement si je n'ai rien noté » (#723), null if the kind has none. */
  onlyIfNothingNoted: boolean | null
  /** « Relevé à importer »'s delay in days (#724), null if none. */
  staleAfterDays: number | null
  /** « Opérations à revoir »'s threshold (#724), null if none. */
  minCount: number | null
  /** What the last reminder of the kind was about (#724); null = none. */
  lastOccurrence: string | null
}

/**
 * A reminder's answer: a message (or null, nothing today), or with the
 * occurrence it is about (#724), remembered once sent (or at once when
 * `message` is null), so that the same one never goes twice.
 */
export type ReminderOutcome =
  | NotificationMessage
  | null
  | { occurrence: string; message: NotificationMessage | null }

/** Writes a reminder's message when its time comes. */
export type ReminderMessage = (
  context: ReminderContext,
) => Promise<ReminderOutcome>

/**
 * Tells the current owner what another user asked of them (#580): reads the
 * shared rows addressed to them, notifies, and marks them told, in their own
 * session. Run by `NotificationsJob` for each user, before the reminders.
 */
export type InboxSource = (now: Date) => Promise<void>

/** A shared expense as a notice reads it; only its email shows the amounts. */
export interface NoticeClaim {
  /** Empty when locked. */
  title: string
  bookedOn: string
  fullyRepaid: boolean
  /** Integer cents: the whole share, what came back, what is left. */
  amountCents: number
  repaidCents: number
  remainingCents: number
  /** « Contester »: the word for the other, or null. */
  disputeNote: string | null
}

/** Reads claims shared between linked people (#561) by id. */
export type NoticeClaimsReader = (
  db: DatabaseService['db'],
  ids: string[],
) => Promise<NoticeClaim[]>

/**
 * Extension points of the notices (`NotificationsService.notices`), filled
 * by the modules that build on notifications when they start (Nest
 * `onModuleInit`): money owed tells which shared claims a notice is about.
 */
export class NoticeExtensions {
  private claims: NoticeClaimsReader | null = null

  registerClaims(reader: NoticeClaimsReader): this {
    this.claims = reader
    return this
  }

  /** The claims reader; null when money owed is not loaded. */
  claimsReader(): NoticeClaimsReader | null {
    return this.claims
  }
}
