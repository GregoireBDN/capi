import { Injectable } from '@nestjs/common'
import { asc, eq } from 'drizzle-orm'
import { DatabaseService } from '#/database/database.service'
import { usersTable } from '#/user/user.schema'
import { EmailService } from './email.service'
import type { EmailStatusDto, EmailTestResultDto } from './email-admin.dto'
import { EmailSendError, smtpErrorClass } from './smtp-errors'

/**
 * The admin's test email (#677, its screen in the admin page #560), the admin's only. Until roles land with the
 * invitations (#546, `users.role`, the oldest user backfilled admin), the
 * admin is the oldest account: the owner who set up the instance.
 */
@Injectable()
export class EmailAdminService {
  constructor(
    private readonly database: DatabaseService,
    private readonly email: EmailService,
  ) {}

  async isAdmin(userId: string): Promise<boolean> {
    const [oldest] = await this.database.db
      .select({ id: usersTable.id })
      .from(usersTable)
      .orderBy(asc(usersTable.createdAt), asc(usersTable.id))
      .limit(1)
    return oldest?.id === userId
  }

  async status(userId: string): Promise<EmailStatusDto> {
    if (!(await this.isAdmin(userId))) {
      return { admin: false, configured: false, from: null }
    }
    return {
      admin: true,
      configured: this.email.enabled,
      from: this.email.from,
    }
  }

  /** Sends the test email to the admin's own address; `null` if not admin. */
  async sendTest(userId: string): Promise<EmailTestResultDto | null> {
    if (!(await this.isAdmin(userId))) return null
    const [user] = await this.database.db
      .select({ email: usersTable.email })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
    if (!user) return null
    try {
      const result = await this.email.sendTest(user.email)
      return {
        status: result === 'sent' ? 'sent' : 'not_configured',
        to: user.email,
      }
    } catch (error) {
      return {
        status: 'failed',
        to: user.email,
        error:
          error instanceof EmailSendError
            ? error.errorClass
            : smtpErrorClass(error),
      }
    }
  }
}
