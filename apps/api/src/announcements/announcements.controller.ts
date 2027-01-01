import {
  Body,
  Controller,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBody,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { CurrentUser, JwtGuard, type RequestUser, TokenAccess } from '#/auth'
import { WithoutOwnerScope } from '#/database/request-scope/owner-scope.interceptor'
import {
  AnnouncementViewDto,
  AskAnnouncementDto,
  NextAnnouncementDto,
} from './announcements.dto'
import { AnnouncementsService } from './announcements.service'

/**
 * The message shown at an opening of Capi (#1850). Session only. The
 * instance's rows, outside the owner's transaction (ADR 0009 § 1): each
 * method asks for the caller's own.
 */
@ApiTags('Announcements')
@WithoutOwnerScope()
@Controller('announcements')
@UseGuards(JwtGuard)
@TokenAccess('none')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@ApiForbiddenResponse({ description: 'Called with an access token.' })
export class AnnouncementsController {
  constructor(private readonly announcements: AnnouncementsService) {}

  @Post('next')
  @HttpCode(200)
  @ApiOperation({
    summary: 'The message to show now, if any',
    description:
      'Asked once each time Capi is opened. Opened in the phone app, it notes that this user has it.',
  })
  @ApiBody({ type: AskAnnouncementDto })
  @ApiOkResponse({ type: NextAnnouncementDto })
  async next(
    @CurrentUser() { sub }: RequestUser,
    @Body() { surface, ios }: AskAnnouncementDto,
  ): Promise<NextAnnouncementDto> {
    const opened = { surface, ios }
    return { announcement: await this.announcements.next(sub, opened) }
  }

  @Put(':id/view')
  @HttpCode(204)
  @ApiOperation({ summary: 'A message was shown, or what it asks is done' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiBody({ type: AnnouncementViewDto })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: 'Not a message for them now.' })
  async view(
    @CurrentUser() { sub }: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { done }: AnnouncementViewDto,
  ): Promise<void> {
    await this.announcements.view(sub, { id, done })
  }
}
