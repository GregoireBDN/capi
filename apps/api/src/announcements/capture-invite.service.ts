import { Injectable, NotFoundException } from '@nestjs/common'
import { and, eq, isNull, lt, sql } from 'drizzle-orm'
import type { AnnouncementSurface } from '@capi/shared/announcements'
import {
  CAPTURE_INVITE_ID,
  CAPTURE_INVITE_MAX_SHOWN,
  captureInviteDue,
  captureInviteNeedsIos,
  captureInviteShowsOn,
} from '@capi/shared/capture-invite'
import { parisToday } from '#/common/calendar'
import { DatabaseService } from '#/database/database.service'
import {
  captureInvitesTable,
  captureWaysTable,
  stoppedInvitesTable,
  transactionsTable,
  usersTable,
} from '#/database/schema'
import { knownPeople } from './announcement-facts'
import type { AnnouncementDto } from './announcements.dto'

const KIND = 'capture' as const

/** The device Capi is being opened on. */
export interface OpenedOn {
  surface: AnnouncementSurface
  /** Null: an iPhone whose browser does not tell its version. */
  ios?: number | null
}

/**
 * The invitation to « Saisie automatique » (#1866), shown by itself when the
 * admin has no message for this opening. Of the account it looks only at
 * whether an operation and a payment noted by Apple Pay exist, as its owner
 * (row-level security), never at what they hold.
 */
@Injectable()
export class CaptureInviteService {
  constructor(private readonly database: DatabaseService) {}

  async next(
    userId: string,
    { surface, ios }: OpenedOn,
    now: Date,
  ): Promise<AnnouncementDto | null> {
    if (!captureInviteShowsOn(surface, ios)) return null
    if (!(await this.due(userId, now))) return null
    return {
      id: CAPTURE_INVITE_ID,
      kind: KIND,
      title: null,
      body: null,
      page: null,
      image: null,
      installUrl: null,
      needsIos: captureInviteNeedsIos(ios),
    }
  }

  /** It was put on screen, or its key was touched: it never comes back. */
  async view(userId: string, done: boolean, now: Date): Promise<void> {
    if (!done && !(await this.due(userId, now))) throw new NotFoundException()
    await this.database.asOwner(userId, () =>
      done ? this.done(now) : this.shown(parisToday(now)),
    )
  }

  /** Whether the admin lets it come. */
  async isOn(): Promise<boolean> {
    const stopped = await this.database.db
      .select({ kind: stoppedInvitesTable.kind })
      .from(stoppedInvitesTable)
      .where(eq(stoppedInvitesTable.kind, KIND))
    return stopped.length === 0
  }

  async switch(on: boolean): Promise<void> {
    const { db } = this.database
    if (on)
      await db
        .delete(stoppedInvitesTable)
        .where(eq(stoppedInvitesTable.kind, KIND))
    else
      await db
        .insert(stoppedInvitesTable)
        .values({ kind: KIND })
        .onConflictDoNothing()
  }

  private async due(userId: string, now: Date): Promise<boolean> {
    const { db } = this.database
    const [person] = await knownPeople(db, now, eq(usersTable.id, userId))
    if (!person || !(await this.isOn())) return false
    const facts = await this.database.asOwner(userId, () => this.facts())
    return captureInviteDue(
      { ...facts, joinedOn: person.joinedOn },
      parisToday(now),
    )
  }

  /** As the owner: row-level security keeps each read to their rows. */
  private async facts() {
    const { db } = this.database
    const [shown] = await db
      .select({
        times: captureInvitesTable.timesShown,
        lastShownOn: captureInvitesTable.lastShownOn,
        doneAt: captureInvitesTable.doneAt,
      })
      .from(captureInvitesTable)
    const works = await db
      .select({ id: captureWaysTable.id })
      .from(captureWaysTable)
      .where(eq(captureWaysTable.source, 'apple_pay'))
      .limit(1)
    // A charge only expected is no operation yet.
    const operations = await db
      .select({ id: transactionsTable.id })
      .from(transactionsTable)
      .where(isNull(transactionsTable.expectedRecurringItemId))
      .limit(1)
    return {
      hasOperations: operations.length > 0,
      works: works.length > 0,
      shown: shown ? { ...shown, done: shown.doneAt !== null } : null,
    }
  }

  /** Two devices at once count as one showing. */
  private async shown(today: string): Promise<void> {
    await this.database.db
      .insert(captureInvitesTable)
      .values({ timesShown: 1, lastShownOn: today })
      .onConflictDoUpdate({
        target: captureInvitesTable.userId,
        set: {
          timesShown: sql`${captureInvitesTable.timesShown} + 1`,
          lastShownOn: today,
        },
        setWhere: and(
          lt(captureInvitesTable.lastShownOn, today),
          lt(captureInvitesTable.timesShown, CAPTURE_INVITE_MAX_SHOWN),
        ),
      })
  }

  /** Only once shown; the first time counts. */
  private async done(now: Date): Promise<void> {
    const rows = await this.database.db
      .update(captureInvitesTable)
      .set({
        doneAt: sql`coalesce(${captureInvitesTable.doneAt}, ${now.toISOString()}::timestamptz)`,
      })
      .returning({ id: captureInvitesTable.id })
    if (rows.length === 0) throw new NotFoundException()
  }
}
