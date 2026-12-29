import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { and, eq, isNotNull } from 'drizzle-orm'
import {
  FEEDBACK_PICTURE_MAX_BYTES,
  FEEDBACK_PICTURE_MAX_SIDE,
  FEEDBACK_PICTURE_MIN_SIDE,
} from '@capi/shared/feedback'
import { checkJpeg } from '#/common/photo/jpeg.rules'
import { DatabaseService } from '#/database/database.service'
import { testerFeedbackTable, usersTable } from '#/database/schema'
import type { SendFeedbackDto } from './feedback.dto'

/**
 * « Un retour » (#1685): a tester's picture of a page and a few words, kept
 * for the admin. Never logged; the refusals never carry what was sent.
 */
@Injectable()
export class FeedbackService {
  constructor(private readonly database: DatabaseService) {}

  /** Runs as the sender (`OwnerScopeInterceptor`). 404 unless a tester. */
  async send(userId: string, dto: SendFeedbackDto): Promise<void> {
    const [tester] = await this.database.db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(and(eq(usersTable.id, userId), isNotNull(usersTable.testerSince)))
    if (!tester) throw new NotFoundException()
    const { picture, text, ...about } = dto
    if (!picture && !text) {
      throw new BadRequestException('A text or a picture is needed')
    }
    if (dto.kind === 'answer' && (!text || picture)) {
      throw new BadRequestException('A missed question goes in words alone')
    }
    await this.database.db.insert(testerFeedbackTable).values({
      ...about,
      text,
      picture: picture && checkedPicture(picture),
    })
  }
}

function checkedPicture(picture: string): string {
  const jpeg = checkJpeg(picture, FEEDBACK_PICTURE_MAX_BYTES)
  if (!jpeg.ok)
    throw new BadRequestException(`Picture refused: ${jpeg.problem}`)
  const { width, height, base64 } = jpeg
  if (
    Math.min(width, height) < FEEDBACK_PICTURE_MIN_SIDE ||
    Math.max(width, height) > FEEDBACK_PICTURE_MAX_SIDE
  ) {
    throw new BadRequestException('Picture refused: size')
  }
  return base64
}
