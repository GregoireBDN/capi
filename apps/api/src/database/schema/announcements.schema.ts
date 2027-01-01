import { type AnyColumn, sql } from 'drizzle-orm'
import {
  check,
  date,
  foreignKey,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core'
import {
  ANNOUNCEMENT_AUDIENCES,
  ANNOUNCEMENT_BODY_MAX,
  ANNOUNCEMENT_IMAGE_MAX_BYTES,
  ANNOUNCEMENT_IMAGE_MAX_SIDE,
  ANNOUNCEMENT_IMAGE_MIN_SIDE,
  ANNOUNCEMENT_KINDS,
  ANNOUNCEMENT_MAX_DAYS,
  ANNOUNCEMENT_PAGES,
  ANNOUNCEMENT_REPEATS,
  ANNOUNCEMENT_TITLE_MAX,
  NAMED_AUDIENCES,
  type AnnouncementAudience,
  type AnnouncementKind,
  type AnnouncementPage,
  type AnnouncementRepeat,
} from '@capi/shared/announcements'
import { CAPTURE_INVITE_MAX_SHOWN } from '@capi/shared/capture-invite'
import { keysOf } from '@capi/shared/usage'
import { coreColumns } from '#/database/schema/core.schema'
import { ownerColumn } from '#/database/schema/owner'
import { usersTable } from '#/user/user.schema'

/** Constant names only (`@capi/shared/announcements`), never anything typed. */
const oneOf = (column: AnyColumn, names: readonly string[]) =>
  sql`${column} in (${sql.raw(names.map((name) => `'${name}'`).join(', '))})`

/** Base64 of the largest picture. */
const IMAGE_MAX_LENGTH = Math.ceil(ANNOUNCEMENT_IMAGE_MAX_BYTES / 3) * 4

const sideOf = (column: AnyColumn) =>
  sql`${column} between ${sql.raw(String(ANNOUNCEMENT_IMAGE_MIN_SIDE))} and ${sql.raw(String(ANNOUNCEMENT_IMAGE_MAX_SIDE))}`

/**
 * The messages the admin shows some users at their next opening (#1850).
 * Written by the admin, read for whoever opens Capi: the instance's own
 * rows, nobody's data, like the identity tables outside row-level security
 * (ADR 0009 § 1). Deleted 90 days after their last day.
 */
export const announcementsTable = pgTable(
  'announcements',
  {
    ...coreColumns,
    kind: text('kind').$type<AnnouncementKind>().notNull(),
    /** All up to the picture are a written message's; the ready-made ones have none. */
    title: text('title'),
    body: text('body'),
    /** Where its key leads, a name from a closed list, never an address. */
    page: text('page').$type<AnnouncementPage>(),
    /** The admin's own picture: a JPEG in base64, its metadata dropped. */
    image: text('image'),
    imageWidth: integer('image_width'),
    imageHeight: integer('image_height'),
    audience: text('audience').$type<AnnouncementAudience>().notNull(),
    repeat: text('repeat').$type<AnnouncementRepeat>().notNull(),
    /** First and last day it is shown, Europe/Paris. */
    startsOn: date('starts_on', { mode: 'string' }).notNull(),
    endsOn: date('ends_on', { mode: 'string' }).notNull(),
    /** « Arrêter »: shown to nobody from then on. */
    stoppedAt: timestamp('stopped_at', { withTimezone: true }),
  },
  (t) => [
    unique('announcements_id_audience_unique').on(t.id, t.audience),
    check(
      'announcements_kind_known',
      oneOf(t.kind, keysOf(ANNOUNCEMENT_KINDS)),
    ),
    check(
      'announcements_audience_known',
      oneOf(t.audience, keysOf(ANNOUNCEMENT_AUDIENCES)),
    ),
    check(
      'announcements_repeat_known',
      oneOf(t.repeat, keysOf(ANNOUNCEMENT_REPEATS)),
    ),
    check(
      'announcements_page_known',
      oneOf(t.page, keysOf(ANNOUNCEMENT_PAGES)),
    ),
    check(
      'announcements_words_when_written',
      sql`(${t.kind} = 'text') = (${t.title} is not null) and (${t.kind} = 'text' or (${t.body} is null and ${t.page} is null and ${t.image} is null))`,
    ),
    check(
      'announcements_image_with_its_sides',
      sql`num_nulls(${t.image}, ${t.imageWidth}, ${t.imageHeight}) in (0, 3)`,
    ),
    // A JPEG's first three bytes, in base64.
    check(
      'announcements_image_light',
      sql`${t.image} like '/9j/%' and char_length(${t.image}) <= ${sql.raw(String(IMAGE_MAX_LENGTH))}`,
    ),
    check(
      'announcements_image_sides',
      sql`${sideOf(t.imageWidth)} and ${sideOf(t.imageHeight)}`,
    ),
    check(
      'announcements_title_short',
      sql`char_length(btrim(${t.title})) between 1 and ${sql.raw(String(ANNOUNCEMENT_TITLE_MAX))}`,
    ),
    check(
      'announcements_body_short',
      sql`char_length(btrim(${t.body})) between 1 and ${sql.raw(String(ANNOUNCEMENT_BODY_MAX))}`,
    ),
    check(
      'announcements_ends_after_start',
      sql`${t.endsOn} - ${t.startsOn} between 0 and ${sql.raw(String(ANNOUNCEMENT_MAX_DAYS - 1))}`,
    ),
  ],
)

/**
 * Whom a message names, for the audiences that are a list of people
 * (`NAMED_AUDIENCES`): the audience is part of the key, so no other message
 * can hold a list.
 */
export const announcementPeopleTable = pgTable(
  'announcement_people',
  {
    announcementId: uuid('announcement_id').notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    audience: text('audience').$type<AnnouncementAudience>().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.announcementId, t.userId] }),
    foreignKey({
      name: 'announcement_people_announcement_fk',
      columns: [t.announcementId, t.audience],
      foreignColumns: [announcementsTable.id, announcementsTable.audience],
    }).onDelete('cascade'),
    check('announcement_people_named', oneOf(t.audience, NAMED_AUDIENCES)),
  ],
)

/**
 * Who saw a message: the last day it was shown to them and when they did
 * what it asks. What keeps « une seule fois » true on every device.
 */
export const announcementViewsTable = pgTable(
  'announcement_views',
  {
    announcementId: uuid('announcement_id')
      .notNull()
      .references(() => announcementsTable.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    /** Europe/Paris. */
    lastShownOn: date('last_shown_on', { mode: 'string' }).notNull(),
    doneAt: timestamp('done_at', { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.announcementId, t.userId] })],
)

/**
 * How far the invitation to « Saisie automatique » went with someone
 * (#1866): shown once, perhaps a second time two weeks later, then never.
 * It comes by itself, so it is no row of `announcements`; a private row.
 */
export const captureInvitesTable = pgTable(
  'capture_invites',
  {
    ...coreColumns,
    userId: ownerColumn(),
    timesShown: smallint('times_shown').notNull(),
    /** Europe/Paris. */
    lastShownOn: date('last_shown_on', { mode: 'string' }).notNull(),
    /** « Activer » was touched. */
    doneAt: timestamp('done_at', { withTimezone: true }),
  },
  (t) => [
    unique('capture_invites_one_per_user').on(t.userId),
    check(
      'capture_invites_not_insisting',
      sql`${t.timesShown} between 1 and ${sql.raw(String(CAPTURE_INVITE_MAX_SHOWN))}`,
    ),
  ],
)

/**
 * The messages that come by themselves, switched off by the admin (#1866):
 * no row, it is on. The instance's own, like `announcements`.
 */
export const stoppedInvitesTable = pgTable(
  'stopped_invites',
  {
    kind: text('kind').$type<'capture'>().primaryKey(),
    stoppedAt: timestamp('stopped_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [check('stopped_invites_kind_known', oneOf(t.kind, ['capture']))],
)
