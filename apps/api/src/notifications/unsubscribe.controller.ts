import {
  Body,
  Controller,
  HttpCode,
  NotFoundException,
  Post,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { eq, sql } from 'drizzle-orm'
import { DatabaseService } from '#/database/database.service'
import { WithoutOwnerScope } from '#/database/request-scope/owner-scope.interceptor'
import { THROTTLE_LIMITS, THROTTLE_TTL } from '#/throttle.config'
import { usersTable } from '#/user/user.schema'
import { NotificationSettingsService } from './notification-settings.service'
import { UnsubscribeDto, UnsubscribeResultDto } from './notifications.dto'
import { isValidUnsubscribeToken } from './unsubscribe'

/**
 * « Ne plus recevoir » (#580): the link of a notification email opens a page
 * of the web app (`/ne-plus-recevoir`), whose one tap calls this. No
 * session: the link is signed for that user and kind (`unsubscribe.ts`), and
 * all it can do is stop that kind by email.
 */
@ApiTags('Notifications')
@Controller('notifications')
@WithoutOwnerScope()
export class UnsubscribeController {
  constructor(
    private readonly database: DatabaseService,
    private readonly settings: NotificationSettingsService,
  ) {}

  @Post('unsubscribe')
  @HttpCode(200)
  @Throttle({
    default: { ttl: THROTTLE_TTL, limit: THROTTLE_LIMITS.unsubscribe },
  })
  @ApiOperation({
    summary: 'Stop a notification by email, from its link',
    description:
      'Signed link of a notification email (#580): that kind stops by email (still on the phone when it was set to both). Security notifications never stop. No session.',
  })
  @ApiBody({ type: UnsubscribeDto })
  @ApiOkResponse({ type: UnsubscribeResultDto })
  @ApiBadRequestResponse({ description: 'A security notification.' })
  @ApiNotFoundResponse({ description: 'A link that is not valid.' })
  async unsubscribe(
    @Body() dto: UnsubscribeDto,
  ): Promise<UnsubscribeResultDto> {
    if (!isValidUnsubscribeToken(dto.user, dto.kind, dto.token)) {
      throw new NotFoundException('Link not valid')
    }
    return this.database.asOwner(dto.user, async () => {
      const [user] = await this.database.db
        .select({ id: usersTable.id })
        .from(usersTable)
        .where(eq(usersTable.id, sql`app_user_id()`))
      if (!user) throw new NotFoundException('Link not valid')
      const { stillOnPhone } = await this.settings.stopEmail(dto.kind)
      return { kind: dto.kind, stillOnPhone }
    })
  }
}
