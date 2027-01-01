import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseFilters,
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
import type { FastifyRequest } from 'fastify'
import { JwtGuard, TokenAccess } from '#/auth'
import { CaptureService } from './capture.service'
import {
  CaptureDto,
  CaptureInboxDto,
  CaptureResultDto,
  ConfirmCaptureDto,
} from './dto/capture.dto'
import {
  CaptureCardsDto,
  CaptureWaysDto,
  PhoneCaptureDto,
  PhoneCaptureResultDto,
  UpdateCaptureCardDto,
} from './dto/phone-capture.dto'
import { OfflineEntryDto, OfflineEntryResultDto } from './dto/offline-entry.dto'
import { OfflineEntryService } from './offline-entry.service'
import { PhoneCaptureService } from './phone-capture.service'
import { PhoneErrorsFilter } from './phone-errors.filter'

@ApiTags('Capture')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@Controller('capture')
export class CaptureController {
  constructor(
    private readonly capture: CaptureService,
    private readonly phone: PhoneCaptureService,
    private readonly offline: OfflineEntryService,
  ) {}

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
    summary: 'Captured lines waiting in « Paiements notés »',
    description: 'Oldest first. Never reachable with a capture key.',
  })
  @ApiOkResponse({ type: CaptureInboxDto })
  inbox(): Promise<CaptureInboxDto> {
    return this.capture.inbox()
  }

  @Post(':id/confirm')
  @TokenAccess('write')
  @ApiBearerAuth()
  @HttpCode(204)
  @ApiOperation({
    summary: 'Take a captured line out of « Paiements notés »',
    description:
      'Optionally filed in a category (its kind follows). Open to a write token (Claude, #1249), never to a capture key. Deleting a wrong line is `DELETE /api/transactions/manual/:id`.',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiBody({ type: ConfirmCaptureDto })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ description: 'Unknown category.' })
  @ApiForbiddenResponse({ description: 'A read-only token or a capture key.' })
  @ApiNotFoundResponse({
    description: 'No captured line waiting with this id.',
  })
  async confirm(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConfirmCaptureDto,
  ): Promise<void> {
    await this.capture.confirm(id, dto)
  }

  @Post(':id/keep')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Keep a payment maybe declined',
    description:
      'The owner’s « Garder » (#1865): the question goes and never comes back; a line not filed yet stays in « Paiements notés ». « Supprimer » is `DELETE /api/transactions/manual/:id`.',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({
    description: 'No payment waiting for this answer with this id.',
  })
  async keep(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.capture.keep(id)
  }

  @Post('offline')
  @ApiOperation({
    summary: 'Send an entry noted without a connection',
    description:
      'An expense or income added in the app while the server could not be reached (#1293), with the fields of `POST /api/transactions/manual` and the phone’s key. Sending a key again gives back its row and creates nothing. An entry whose bank row was already imported (same account and amount, a few days apart) waits in « Paiements notés ».',
  })
  @ApiBody({ type: OfflineEntryDto })
  @ApiCreatedResponse({ type: OfflineEntryResultDto })
  @ApiBadRequestResponse({
    description:
      'As `POST /api/transactions/manual`: unknown category, closed account, future day, over the daily cap, or invalid body. The phone keeps the entry to correct it.',
  })
  sendOffline(@Body() dto: OfflineEntryDto): Promise<OfflineEntryResultDto> {
    return this.offline.send(dto)
  }

  @Post('phone')
  @TokenAccess('capture')
  @UseFilters(PhoneErrorsFilter)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Note a payment the « Capi » shortcut sends as text',
    description:
      'For the iPhone shortcut (#1018): a phrase said to Siri or typed (« 8 € café »), or the Apple Pay automation’s text (amount, merchant, card, one per line). Read without floats, noted as one line « à confirmer »; a known card lands on its account. The answer’s `noted` is French, for the phone to show; so are the 400 messages. With a capture key (which reads nothing, #1224), an image’s answer only says how many payments were read: `id` null, `skipped` 0, never which were already in Capi.',
  })
  @ApiBody({ type: PhoneCaptureDto })
  @ApiCreatedResponse({ type: PhoneCaptureResultDto })
  @ApiBadRequestResponse({
    description: 'No amount or merchant found, or an invalid amount.',
  })
  @ApiForbiddenResponse({ description: 'A read-only token.' })
  @ApiUnauthorizedResponse({
    description: 'A revoked or expired key, said in French.',
  })
  note(
    @Body() dto: PhoneCaptureDto,
    @Req() request: FastifyRequest,
  ): Promise<PhoneCaptureResultDto> {
    const blind = request.accessToken?.scope === 'capture'
    return this.phone.note(dto, new Date(), blind)
  }

  @Get('cards')
  @ApiOperation({
    summary: 'Cards the Apple Pay shortcut named, with their account',
    description: 'By name. Never reachable with a capture key.',
  })
  @ApiOkResponse({ type: CaptureCardsDto })
  cards(): Promise<CaptureCardsDto> {
    return this.phone.cards()
  }

  @Get('ways')
  @ApiOperation({
    summary: 'Ways of the phone that already noted a payment',
    description:
      'Apple Pay, Siri, a screenshot, a photo: each once Capi received a payment by it. Never reachable with a capture key.',
  })
  @ApiOkResponse({ type: CaptureWaysDto })
  ways(): Promise<CaptureWaysDto> {
    return this.phone.ways()
  }

  @Patch('cards/:id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Move a card to another account',
    description: 'Its lines still in « Paiements notés » move with it.',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiBody({ type: UpdateCaptureCardDto })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ description: 'Unknown or archived account.' })
  @ApiNotFoundResponse()
  async moveCard(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCaptureCardDto,
  ): Promise<void> {
    await this.phone.moveCard(id, dto.accountId)
  }

  @Delete('cards/:id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Forget a card',
    description: 'Its next payment asks again which account it pays from.',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  async forgetCard(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.phone.forgetCard(id)
  }
}
