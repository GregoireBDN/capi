import { ForbiddenException } from '@nestjs/common'
import { DatabaseService } from '#/database/database.service'
import { moduleIsOn } from '#/database/request-scope/module-switches'
import { OAUTH_ERRORS } from './oauth.constants'

/**
 * No assistant is connected while the user has « Assistant IA » off
 * (#1053): the consent page says so instead of asking. Read as the user,
 * their switches being private rows.
 */
export async function assertAssistantOn(
  database: DatabaseService,
  userId: string,
): Promise<void> {
  const read = () => moduleIsOn(database.db, userId, 'assistant')
  // Specs that replace the database with a double of `db` only.
  const on =
    database instanceof DatabaseService
      ? await database.asOwner(userId, read)
      : await read()
  if (!on) throw new ForbiddenException(OAUTH_ERRORS.ASSISTANT_OFF)
}
