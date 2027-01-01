import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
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
import { AdminGuard, JwtGuard, TokenAccess } from '#/auth'
import { WithoutOwnerScope } from '#/database/request-scope/owner-scope.interceptor'
import { AdminAnnouncementsService } from './admin-announcements.service'
import { CaptureInviteService } from './capture-invite.service'
import {
  AdminAnnouncementsDto,
  AnnouncementImageDto,
  CaptureInviteSwitchDto,
  CreateAnnouncementDto,
} from './announcements.dto'

/** The admin's « Messages » (#1850): session only, admin only (404). */
@ApiTags('Admin')
@WithoutOwnerScope()
@Controller('admin/announcements')
@UseGuards(JwtGuard, AdminGuard)
@TokenAccess('none')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@ApiNotFoundResponse({ description: 'Not an admin, or no such message.' })
@ApiForbiddenResponse({ description: 'Called with an access token.' })
export class AdminAnnouncementsController {
  constructor(
    private readonly announcements: AdminAnnouncementsService,
    private readonly captureInvite: CaptureInviteService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'The messages, and whom one can be for (admin)',
    description:
      'How many saw each, never who. Of each person: first name, tester, « Code anti-oubli », phone app, here lately; nothing of their money.',
  })
  @ApiOkResponse({ type: AdminAnnouncementsDto })
  read(): Promise<AdminAnnouncementsDto> {
    return this.announcements.read()
  }

  @Post()
  @HttpCode(204)
  @ApiOperation({ summary: 'Show a message to some users (admin)' })
  @ApiBody({ type: CreateAnnouncementDto })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({
    description: 'Words, image, days or people not right.',
  })
  @ApiConflictResponse({
    description: 'Nobody to show it to, or no phone app to install yet.',
  })
  async create(@Body() dto: CreateAnnouncementDto): Promise<void> {
    await this.announcements.create(dto)
  }

  @Put('capture-invite')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Offer « Saisie automatique » by itself, or stop it (admin)',
  })
  @ApiBody({ type: CaptureInviteSwitchDto })
  @ApiNoContentResponse()
  async switchCaptureInvite(
    @Body() { on }: CaptureInviteSwitchDto,
  ): Promise<void> {
    await this.captureInvite.switch(on)
  }

  @Get(':id/image')
  @ApiOperation({ summary: 'The picture of a message (admin)' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiOkResponse({ type: AnnouncementImageDto })
  image(@Param('id', ParseUUIDPipe) id: string): Promise<AnnouncementImageDto> {
    return this.announcements.image(id)
  }

  @Post(':id/stop')
  @HttpCode(204)
  @ApiOperation({ summary: 'Stop showing a message (admin)' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiNoContentResponse()
  async stop(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.announcements.stop(id)
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a message and who saw it (admin)' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiNoContentResponse()
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.announcements.remove(id)
  }
}
