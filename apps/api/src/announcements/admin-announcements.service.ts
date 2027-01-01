import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { and, desc, eq, getTableColumns, isNull, sql } from 'drizzle-orm'
import {
  ANNOUNCEMENT_MAX_DAYS,
  concerns,
  isNamedAudience,
} from '@capi/shared/announcements'
import { shortNames } from '#/admin'
import { daysBetween, isCalendarDate, parisToday } from '#/common/calendar'
import { env } from '#/config/env'
import { DatabaseService } from '#/database/database.service'
import {
  announcementPeopleTable,
  announcementsTable,
  announcementViewsTable,
} from '#/database/schema'
import { type KnownPerson, knownPeople } from './announcement-facts'
import { checkedImage, readImage } from './announcement-image'
import { CaptureInviteService } from './capture-invite.service'
import type {
  AdminAnnouncementDto,
  AdminAnnouncementsDto,
  AnnouncementImageDto,
  CreateAnnouncementDto,
} from './announcements.dto'

const ERRORS = {
  WORDS:
    'Only a written message has a title, a text, a page or an image, and needs a title',
  DAYS: `From today on, for 1 to ${ANNOUNCEMENT_MAX_DAYS} days`,
  PEOPLE: 'People are named for « picked » only, each a user who can see it',
  NOBODY: 'Nobody to show it to',
  NO_APP: 'The phone app cannot be installed yet (TESTFLIGHT_URL)',
} as const

/** All of a message but its picture, read on its own. */
const {
  image: _image,
  imageWidth: _width,
  imageHeight: _height,
  createdAt: _created,
  updatedAt: _updated,
  ...listColumns
} = getTableColumns(announcementsTable)
const MESSAGE = {
  ...listColumns,
  hasImage: sql<boolean>`${announcementsTable.image} is not null`,
}
type Message = Omit<
  typeof announcementsTable.$inferSelect,
  'image' | 'imageWidth' | 'imageHeight' | 'createdAt' | 'updatedAt'
> & { hasImage: boolean }

/**
 * The admin's « Messages » (#1850): what is shown to whom, and how many saw
 * it. Who saw what is counted, never named.
 */
@Injectable()
export class AdminAnnouncementsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly captureInvite: CaptureInviteService,
  ) {}

  async read(now = new Date()): Promise<AdminAnnouncementsDto> {
    const { db } = this.database
    const [messages, named, views, people, captureInvite] = await Promise.all([
      db
        .select(MESSAGE)
        .from(announcementsTable)
        .orderBy(desc(announcementsTable.startsOn), announcementsTable.id),
      db.select().from(announcementPeopleTable),
      db.select().from(announcementViewsTable),
      knownPeople(db, now),
      this.captureInvite.isOn(),
    ])
    const names = shortNames(people.map(({ name }) => name))
    return {
      today: parisToday(now),
      installable: !!env.TESTFLIGHT_URL,
      captureInvite,
      people: people.map(({ joinedOn: _, ...person }, i) => ({
        ...person,
        name: names[i],
      })),
      announcements: messages.map((message) =>
        listed(message, {
          people,
          named: usersOf(named, message.id),
          seen: usersOf(views, message.id),
        }),
      ),
    }
  }

  async create(dto: CreateAnnouncementDto, now = new Date()): Promise<void> {
    checkWords(dto)
    checkDays(dto, parisToday(now))
    if (dto.kind === 'app' && !env.TESTFLIGHT_URL)
      throw new ConflictException(ERRORS.NO_APP)
    const people = await knownPeople(this.database.db, now)
    const named = namedIn(dto, people)
    if (!people.some((p) => concerns(dto, p, named.has(p.id))))
      throw new ConflictException(ERRORS.NOBODY)

    const { people: _, image, ...message } = dto
    const picture = image === null ? {} : checkedImage(image)
    await this.database.db.transaction(async (tx) => {
      const [{ id }] = await tx
        .insert(announcementsTable)
        .values({ ...message, ...picture })
        .returning({ id: announcementsTable.id })
      if (named.size === 0) return
      await tx.insert(announcementPeopleTable).values(
        [...named].map((userId) => ({
          announcementId: id,
          userId,
          audience: dto.audience,
        })),
      )
    })
  }

  image(id: string): Promise<AnnouncementImageDto> {
    return readImage(this.database.db, id)
  }

  /** Shown to nobody from now on; stopping again changes nothing. */
  async stop(id: string, now = new Date()): Promise<void> {
    await this.exists(id)
    await this.database.db
      .update(announcementsTable)
      .set({ stoppedAt: now })
      .where(
        and(
          eq(announcementsTable.id, id),
          isNull(announcementsTable.stoppedAt),
        ),
      )
  }

  /** With who it named and who saw it. */
  async remove(id: string): Promise<void> {
    await this.exists(id)
    await this.database.db
      .delete(announcementsTable)
      .where(eq(announcementsTable.id, id))
  }

  private async exists(id: string): Promise<void> {
    const [row] = await this.database.db
      .select({ id: announcementsTable.id })
      .from(announcementsTable)
      .where(eq(announcementsTable.id, id))
    if (!row) throw new NotFoundException()
  }
}

/** The people of one message, among the rows of all. */
const usersOf = (
  rows: readonly { announcementId: string; userId: string }[],
  id: string,
): Set<string> =>
  new Set(rows.filter((r) => r.announcementId === id).map((r) => r.userId))

/**
 * A message of the list, with how many it is for: who saw it, and who else
 * it still concerns. Someone who joined after its last day is not counted.
 */
function listed(
  { stoppedAt, ...message }: Message,
  who: { people: KnownPerson[]; named: Set<string>; seen: Set<string> },
): AdminAnnouncementDto {
  const lastDay = stoppedAt ? parisToday(stoppedAt) : message.endsOn
  const others = who.people.filter(
    (person) =>
      !who.seen.has(person.id) &&
      person.joinedOn <= lastDay &&
      concerns(message, person, who.named.has(person.id)),
  )
  return {
    ...message,
    stoppedAt: stoppedAt?.toISOString() ?? null,
    seen: who.seen.size,
    people: who.seen.size + others.length,
  }
}

function checkWords(dto: CreateAnnouncementDto): void {
  const { kind, title, body, page, image } = dto
  const right =
    kind === 'text'
      ? title !== null
      : [title, body, page, image].every((one) => one === null)
  if (!right) throw new BadRequestException(ERRORS.WORDS)
}

function checkDays(
  { startsOn, endsOn }: CreateAnnouncementDto,
  today: string,
): void {
  const days =
    isCalendarDate(startsOn) && isCalendarDate(endsOn)
      ? daysBetween(startsOn, endsOn)
      : -1
  if (startsOn < today || days < 0 || days >= ANNOUNCEMENT_MAX_DAYS)
    throw new BadRequestException(ERRORS.DAYS)
}

/**
 * Whom the message names: the people picked, or those who no longer come,
 * written down now since coming back would take them off that list.
 */
function namedIn(
  { audience, people: picked }: CreateAnnouncementDto,
  people: readonly KnownPerson[],
): Set<string> {
  const known = new Set(people.map(({ id }) => id))
  const right =
    audience === 'picked'
      ? picked.length > 0 && picked.every((id) => known.has(id))
      : picked.length === 0
  if (!right) throw new BadRequestException(ERRORS.PEOPLE)
  if (!isNamedAudience(audience)) return new Set()
  return new Set(
    audience === 'picked'
      ? picked
      : people.filter(({ away }) => away).map(({ id }) => id),
  )
}
