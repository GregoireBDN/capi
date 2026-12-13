import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { JwtGuard, TokenAccess } from '#/auth'
import { CaptureService } from './capture.service'
import {
  CaptureDto,
  CaptureInboxDto,
  CaptureResultDto,
  ConfirmCaptureDto,
} from './dto/capture.dto'

@ApiTags('Capture')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@Controller('capture')
export class CaptureController {
  constructor(private readonly capture: CaptureService) {}

  @Post()
  @TokenAccess('capture')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Send payments captured on the phone',
    description:
      'For the capture key (#1017) and Claude: each line becomes a manual transaction « à confirmer » on the first checking account, filed by the first matching rule or else left for review, and replaced by its bank row when the statement is imported. All lines or none; sending a key again creates nothing more.',
  })
  @ApiBody({ type: CaptureDto })
  @ApiCreatedResponse({ type: CaptureResultDto })
  @ApiBadRequestResponse({
    description:
      'Invalid amount, currency, day in the future, no checking account, or invalid body.',
  })
  @ApiForbiddenResponse({ description: 'A read-only token.' })
  send(@Body() dto: CaptureDto): Promise<CaptureResultDto> {
    return this.capture.capture(dto)
  }

  @Get()
  @ApiOperation({
    summary: 'Captured lines waiting in « À confirmer »',
    description: 'Oldest first. Never reachable with a capture key.',
  })
  @ApiOkResponse({ type: CaptureInboxDto })
  inbox(): Promise<CaptureInboxDto> {
    return this.capture.inbox()
  }

  @Post(':id/confirm')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Take a captured line out of « À confirmer »',
    description:
      'Optionally filed in a category (its kind follows). Deleting a wrong line is `DELETE /api/transactions/manual/:id`.',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiBody({ type: ConfirmCaptureDto })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ description: 'Unknown category.' })
  @ApiNotFoundResponse({
    description: 'No captured line waiting with this id.',
  })
  async confirm(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConfirmCaptureDto,
  ): Promise<void> {
    await this.capture.confirm(id, dto)
  }
}
