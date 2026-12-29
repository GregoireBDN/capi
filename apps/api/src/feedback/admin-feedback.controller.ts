import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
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
import {
  AdminGuard,
  CurrentUser,
  JwtGuard,
  type RequestUser,
  TokenAccess,
} from '#/auth'
import { WithoutOwnerScope } from '#/database/request-scope/owner-scope.interceptor'
import { AdminFeedbackService } from './admin-feedback.service'
import {
  FeedbackDto,
  FeedbackPictureDto,
  SetFeedbackStateDto,
} from './feedback.dto'

/**
 * The admin's « Retours » (#1685): session only, admin only (404 for anyone
 * else). The rows are the testers', so the path check of the owner's scope
 * does not apply: the service opens the admin's own.
 */
@ApiTags('Admin')
@WithoutOwnerScope()
@Controller('admin/feedback')
@UseGuards(JwtGuard, AdminGuard)
@TokenAccess('none')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@ApiNotFoundResponse({ description: 'Not an admin, or no such feedback.' })
@ApiForbiddenResponse({ description: 'Called with an access token.' })
export class AdminFeedbackController {
  constructor(private readonly feedback: AdminFeedbackService) {}

  @Get()
  @ApiOperation({
    summary: 'What the testers sent (admin)',
    description: 'The newest first, without the pictures.',
  })
  @ApiOkResponse({ type: [FeedbackDto] })
  list(@CurrentUser() admin: RequestUser): Promise<FeedbackDto[]> {
    return this.feedback.list(admin.sub)
  }

  @Get(':id/picture')
  @ApiOperation({ summary: 'The picture of a feedback (admin)' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiOkResponse({ type: FeedbackPictureDto })
  async picture(
    @CurrentUser() admin: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<FeedbackPictureDto> {
    return { picture: await this.feedback.picture(admin.sub, id) }
  }

  @Put(':id/state')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Set a feedback aside to do, settle it or reopen it (admin)',
    description: 'A settled one is deleted after 90 days.',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiBody({ type: SetFeedbackStateDto })
  @ApiNoContentResponse()
  async setState(
    @CurrentUser() admin: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { state }: SetFeedbackStateDto,
  ): Promise<void> {
    await this.feedback.setState(admin.sub, id, state)
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a feedback and its picture (admin)' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiNoContentResponse()
  async remove(
    @CurrentUser() admin: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.feedback.remove(admin.sub, id)
  }
}
