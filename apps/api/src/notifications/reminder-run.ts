import { eq, sql } from 'drizzle-orm'
import type { DatabaseService } from '#/database/database.service'
import { usersTable } from '#/database/schema'
import { parisClock } from './notification-clock'
import type { ReminderMessage } from './notification-hooks'
import type {
  NotificationKindDefinition,
  NotificationMessage,
} from './notification-kinds'
import { notificationSettingsTable } from './notifications.schema'

/** One reminder of the current owner's, for `NotificationsService.runReminders`. */

type Db = DatabaseService['db']

/** `NotificationsService.notify`. */
type Notify = (
  kind: string,
  message: NotificationMessage,
  now: Date,
  options: { reminderOn?: string },
) => Promise<'off' | 'queued' | 'sent' | 'late'>

/** What the user chose for a reminder, or its defaults. */
type ReminderSetting = Pick<
  typeof notificationSettingsTable.$inferSelect,
  | 'enabled'
  | 'channel'
  | 'remindAtMinute'
  | 'remindDays'
  | 'remindDayOfMonth'
  | 'onlyIfNothingNoted'
  | 'staleAfterDays'
  | 'minCount'
  | 'lastOccurrence'
>

/** A reminder whose time has come. */
interface DueReminder {
  kind: string
  definition: NotificationKindDefinition
  setting: ReminderSetting
  write: ReminderMessage
}

/** Whether a reminder's time has come on this day. */
export function isReminderTime(
  setting: ReminderSetting,
  clock: ReturnType<typeof parisClock>,
): boolean {
  if (
    setting.remindAtMinute === null ||
    setting.remindDays === null ||
    clock.minute < setting.remindAtMinute
  ) {
    return false
  }
  return setting.remindDayOfMonth !== null
    ? Number(clock.date.slice(8, 10)) >= setting.remindDayOfMonth
    : (setting.remindDays & (1 << clock.weekday)) !== 0
}

/** Looks at one reminder for today; true when it was queued or sent. */
export async function remind(
  db: Db,
  { kind, definition, setting, write }: DueReminder,
  { now, notify }: { now: Date; notify: Notify },
): Promise<boolean> {
  const { date: today } = parisClock(now)
  await db
    .insert(notificationSettingsTable)
    .values({
      kind,
      enabled: setting.enabled,
      channel: setting.channel,
      remindAtMinute: definition.reminder ? setting.remindAtMinute : null,
      remindDays: definition.reminder ? setting.remindDays : null,
      lastRemindedOn: today,
    })
    .onConflictDoUpdate({
      target: [
        notificationSettingsTable.userId,
        notificationSettingsTable.kind,
      ],
      set: { lastRemindedOn: today },
    })
  const outcome = await write({
    today,
    now,
    onlyIfNothingNoted: setting.onlyIfNothingNoted,
    staleAfterDays: setting.staleAfterDays,
    minCount: setting.minCount,
    lastOccurrence: setting.lastOccurrence,
  })
  const { message, occurrence } =
    outcome !== null && 'occurrence' in outcome
      ? outcome
      : { message: outcome, occurrence: null }
  let remember = occurrence
  let went = false
  // The same occurrence as last time went already.
  if (
    message &&
    (occurrence === null || occurrence !== setting.lastOccurrence)
  ) {
    // A reminder goes at its own time; a digest one waits like any other.
    const result = await notify(
      kind,
      message,
      now,
      definition.reminder ? { reminderOn: today } : {},
    )
    went = result === 'queued' || result === 'sent'
    // Not sent (quiet hours): the same occurrence may go another day.
    if (!went) remember = null
  }
  if (remember !== null && remember !== setting.lastOccurrence) {
    await db
      .update(notificationSettingsTable)
      .set({ lastOccurrence: remember })
      .where(eq(notificationSettingsTable.kind, kind))
  }
  return went
}

/** Whether the current owner is an admin account (#704). */
export async function ownerIsAdmin(db: Db): Promise<boolean> {
  const [user] = await db
    .select({ role: usersTable.role })
    .from(usersTable)
    .where(eq(usersTable.id, sql`app_user_id()`))
  return user?.role === 'admin'
}
