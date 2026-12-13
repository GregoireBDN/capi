import { Inject, Injectable, type OnModuleInit } from '@nestjs/common'
import { and, isNull, sql } from 'drizzle-orm'
import { DatabaseService } from '#/database/database.service'
import { transactionsTable } from '#/database/schema'
import type { NotificationMessage } from '../notification-kinds'
import type { ReminderContext } from '../notification-hooks'
import { NotificationsService } from '../notifications.service'
import { APP_TIME_ZONE } from '#/common/calendar'

export const NOTE_MY_DAY = 'note_my_day'

/** The page the tap opens: « Ajouter une dépense », over the dashboard. */
export const NOTE_MY_DAY_URL = '/dashboard?add=expense'

/** The reminder's text: no amount, ever (#721). */
export const NOTE_MY_DAY_MESSAGE: NotificationMessage = {
  title: 'Noter ma journée',
  body: 'Une dépense aujourd’hui ? Note-la en 10 s',
  url: NOTE_MY_DAY_URL,
}

/**
 * « Noter ma journée » (#723): every evening (21 h by default), a nudge to
 * note the day's expenses by hand. With « Seulement si je n'ai rien noté
 * aujourd'hui » (on by default), skipped on a day the user added a manual
 * transaction (Europe/Paris), a « Prévu » Capi made (#661) not counting.
 */
@Injectable()
export class NoteMyDayReminder implements OnModuleInit {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(NotificationsService)
    private readonly notifications: NotificationsService,
  ) {}

  onModuleInit(): void {
    this.notifications.registerReminder(NOTE_MY_DAY, (context) =>
      this.message(context),
    )
  }

  async message(context: ReminderContext): Promise<NotificationMessage | null> {
    if (context.onlyIfNothingNoted && (await this.notedOn(context.today))) {
      return null
    }
    return NOTE_MY_DAY_MESSAGE
  }

  /** Whether the current owner added a transaction by hand on `day`. */
  async notedOn(day: string): Promise<boolean> {
    const [row] = await this.database.db
      .select({ id: transactionsTable.id })
      .from(transactionsTable)
      .where(
        and(
          sql`${transactionsTable.manual}`,
          isNull(transactionsTable.expectedRecurringItemId),
          sql`(${transactionsTable.createdAt} at time zone ${APP_TIME_ZONE})::date = ${day}::date`,
        ),
      )
      .limit(1)
    return row !== undefined
  }
}
