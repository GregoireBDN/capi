import { Injectable, NotFoundException } from '@nestjs/common'
import { and, asc, eq, gte, isNull, lte, sql } from 'drizzle-orm'
import { concerns, showsOn } from '@capi/shared/announcements'
import { CAPTURE_INVITE_ID } from '@capi/shared/capture-invite'
import { parisToday } from '#/common/calendar'
import { env } from '#/config/env'
import { DatabaseService } from '#/database/database.service'
import {
  announcementPeopleTable,
  announcementsTable,
  announcementViewsTable,
  usersTable,
} from '#/database/schema'
import { knownPeople } from './announcement-facts'
import { readImage } from './announcement-image'
import type { AnnouncementDto } from './announcements.dto'
import { CaptureInviteService, type OpenedOn } from './capture-invite.service'

/**
 * What someone is shown when they open Capi (#1850): one message at a time,
 * the oldest first, and « Saisie automatique » (#1866) when there is none. The server alone says whether it is for them and whether
 * they saw it already, so « une seule fois » holds from one device to the
 * next.
 */
@Injectable()
export class AnnouncementsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly captureInvite: CaptureInviteService,
  ) {}

  /** The message to show now, if any. Notes that the phone app was opened. */
  async next(
    userId: string,
    opened: OpenedOn,
    now = new Date(),
  ): Promise<AnnouncementDto | null> {
    const { surface } = opened
    if (surface === 'app') await this.appOpened(userId, now)
    const found = await this.waiting(userId, now)
    const next = found.find(
      ({ kind }) =>
        showsOn(kind, surface) && (kind !== 'app' || !!env.TESTFLIGHT_URL),
    )
    if (!next) return this.captureInvite.next(userId, opened, now)
    const { id, kind, title, body, page } = next
    const image = next.hasImage ? await readImage(this.database.db, id) : null
    const installUrl = (kind === 'app' && env.TESTFLIGHT_URL) || null
    return { id, kind, title, body, page, image, installUrl, needsIos: null }
  }

  /** It was put on screen, or what it asks is done. */
  async view(
    userId: string,
    { id, done }: { id: string; done: boolean },
    now = new Date(),
  ): Promise<void> {
    if (id === CAPTURE_INVITE_ID)
      return this.captureInvite.view(userId, done, now)
    if (done) return this.done(userId, id, now)
    const found = await this.waiting(userId, now)
    if (!found.some((message) => message.id === id))
      throw new NotFoundException()
    const lastShownOn = parisToday(now)
    await this.database.db
      .insert(announcementViewsTable)
      .values({ announcementId: id, userId, lastShownOn })
      .onConflictDoUpdate({
        target: [
          announcementViewsTable.announcementId,
          announcementViewsTable.userId,
        ],
        set: { lastShownOn },
      })
  }

  /** Only of a message they were shown; the first time counts. */
  private async done(userId: string, id: string, now: Date): Promise<void> {
    const [row] = await this.database.db
      .update(announcementViewsTable)
      .set({
        doneAt: sql`coalesce(${announcementViewsTable.doneAt}, ${now.toISOString()}::timestamptz)`,
      })
      .where(
        and(
          eq(announcementViewsTable.announcementId, id),
          eq(announcementViewsTable.userId, userId),
        ),
      )
      .returning({ id: announcementViewsTable.announcementId })
    if (!row) throw new NotFoundException()
  }

  /** The messages of today still to show them, the oldest first. */
  private async waiting(userId: string, now: Date) {
    const { db } = this.database
    const [person] = await knownPeople(db, now, eq(usersTable.id, userId))
    if (!person) return []
    const today = parisToday(now)
    const rows = await db
      .select({
        id: announcementsTable.id,
        kind: announcementsTable.kind,
        title: announcementsTable.title,
        body: announcementsTable.body,
        page: announcementsTable.page,
        hasImage: sql<boolean>`${announcementsTable.image} is not null`,
        audience: announcementsTable.audience,
        repeat: announcementsTable.repeat,
        named: sql<boolean>`${announcementPeopleTable.userId} is not null`,
        lastShownOn: announcementViewsTable.lastShownOn,
        doneAt: announcementViewsTable.doneAt,
      })
      .from(announcementsTable)
      .leftJoin(
        announcementPeopleTable,
        and(
          eq(announcementPeopleTable.announcementId, announcementsTable.id),
          eq(announcementPeopleTable.userId, userId),
        ),
      )
      .leftJoin(
        announcementViewsTable,
        and(
          eq(announcementViewsTable.announcementId, announcementsTable.id),
          eq(announcementViewsTable.userId, userId),
        ),
      )
      .where(
        and(
          lte(announcementsTable.startsOn, today),
          gte(announcementsTable.endsOn, today),
          isNull(announcementsTable.stoppedAt),
        ),
      )
      .orderBy(asc(announcementsTable.createdAt), asc(announcementsTable.id))
    return rows.filter(
      (row) =>
        concerns(row, person, row.named) &&
        row.doneAt === null &&
        (row.lastShownOn === null ||
          (row.repeat === 'daily' && row.lastShownOn < today)),
    )
  }

  private async appOpened(userId: string, now: Date): Promise<void> {
    await this.database.db
      .update(usersTable)
      .set({ appOpenedAt: now })
      .where(
        and(
          eq(usersTable.id, userId),
          eq(usersTable.role, 'user'),
          isNull(usersTable.appOpenedAt),
        ),
      )
  }
}
