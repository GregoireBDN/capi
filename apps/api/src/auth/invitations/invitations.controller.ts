import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger'
import type { PublicKeyCredentialCreationOptionsJSON } from '@simplewebauthn/server'
import { Throttle } from '@nestjs/throttler'
import type { FastifyReply } from 'fastify'
import { TokenAccess } from '#/auth/access-tokens/token-access.decorator'
import { CurrentUser } from '#/auth/decorators/current-user.decorator'
import { AdminGuard } from '#/auth/guards/admin.guard'
import { JwtGuard } from '#/auth/guards/jwt.guard'
import { WEBAUTHN_OPTIONS_SCHEMA } from '#/auth/passkeys/dto/passkey.dto'
import type { RequestUser } from '#/auth/request-user'
import { setSessionCookies } from '#/auth/session-cookies'
import { WithoutOwnerScope } from '#/database/request-scope/owner-scope.interceptor'
import { THROTTLE_LIMITS, THROTTLE_TTL } from '#/throttle.config'
import {
  AcceptInvitationDto,
  CreateInvitationDto,
  InvitationCodeDto,
  InvitationDto,
  InvitationPasskeyOptionsDto,
  InvitationPreviewDto,
  IssuedInvitationDto,
} from './dto/invitation.dto'
import { InvitationSignUpService } from './invitation-sign-up.service'
import { InvitationsService } from './invitations.service'

const INVITATION_THROTTLE = {
  default: { ttl: THROTTLE_TTL, limit: THROTTLE_LIMITS.invitation },
}

/**
 * The admin's invitations (#546): session only, admin only (404 for anyone
 * else). Identity tables only: no owner scope.
 */
@ApiTags('Invitations')
@WithoutOwnerScope()
@Controller('invitations')
@UseGuards(JwtGuard, AdminGuard)
@TokenAccess('none')
@ApiCookieAuth('token')
export class InvitationsController {
  constructor(private readonly invitations: InvitationsService) {}

  @Get()
  @ApiOperation({ summary: 'Invitations not used yet (admin)' })
  @ApiOkResponse({ type: [InvitationDto] })
  @ApiNotFoundResponse({ description: 'Not an admin.' })
  list(): Promise<InvitationDto[]> {
    return this.invitations.list()
  }

  @Post()
  @ApiOperation({
    summary: 'Invite someone (admin)',
    description:
      'A single-use code valid 7 days. With an email: creates their user, `invited` (no password, no sign-in), and emails them the link (never returned: the admin cannot open it). Without: answers the link once, for the admin to share (#1693).',
  })
  @ApiBody({ type: CreateInvitationDto })
  @ApiCreatedResponse({ type: IssuedInvitationDto })
  @ApiConflictResponse({ description: 'An account already uses this email.' })
  @ApiNotFoundResponse({ description: 'Not an admin.' })
  @ApiForbiddenResponse({ description: 'Called with an access token.' })
  create(
    @CurrentUser() user: RequestUser,
    @Body() dto: CreateInvitationDto,
  ): Promise<IssuedInvitationDto> {
    return this.invitations.invite(user.sub, dto)
  }

  @Post(':id/resend')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Resend an invitation (admin)',
    description:
      'A new code, emailed or answered as a link to share; the previous one stops working.',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiOkResponse({ type: IssuedInvitationDto })
  @ApiNotFoundResponse()
  @ApiForbiddenResponse({ description: 'Called with an access token.' })
  resend(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<IssuedInvitationDto> {
    return this.invitations.resend(user.sub, id)
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Cancel an invitation (admin)',
    description: 'Deletes the invited user with it.',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  @ApiForbiddenResponse({ description: 'Called with an access token.' })
  async cancel(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.invitations.cancel(user.sub, id)
  }
}

/**
 * The sign-up page's side (#546): public, rate limited like `register`, the
 * code in the body (never in a URL). Every refusal is the same 400.
 */
@ApiTags('Auth')
@WithoutOwnerScope()
@Controller('auth/invitation')
export class InvitationSignUpController {
  constructor(private readonly invitations: InvitationSignUpService) {}

  @Post()
  @HttpCode(200)
  @Throttle(INVITATION_THROTTLE)
  @ApiOperation({ summary: 'What the sign-up page shows from a code' })
  @ApiBody({ type: InvitationCodeDto })
  @ApiOkResponse({ type: InvitationPreviewDto })
  @ApiBadRequestResponse({
    description: 'Wrong, used, expired or revoked code.',
  })
  @ApiTooManyRequestsResponse()
  preview(@Body() dto: InvitationCodeDto): Promise<InvitationPreviewDto> {
    return this.invitations.preview(dto.code)
  }

  @Post('passkey-options')
  @HttpCode(200)
  @Throttle(INVITATION_THROTTLE)
  @ApiOperation({ summary: 'Start creating the passkey of an invited user' })
  @ApiBody({ type: InvitationPasskeyOptionsDto })
  @ApiOkResponse({ schema: WEBAUTHN_OPTIONS_SCHEMA })
  @ApiBadRequestResponse({
    description: 'Wrong, used, expired or revoked code.',
  })
  @ApiTooManyRequestsResponse()
  passkeyOptions(
    @Body() dto: InvitationPasskeyOptionsDto,
  ): Promise<PublicKeyCredentialCreationOptionsJSON> {
    return this.invitations.passkeyOptions(dto.code, dto.email)
  }

  @Post('accept')
  @Throttle(INVITATION_THROTTLE)
  @ApiOperation({
    summary: 'Finish an invited account and sign in',
    description:
      'Name, and a password, a passkey or both. Spends the code; sets the session cookies. Sent again with the same password within 15 minutes (its answer was lost), it signs in.',
  })
  @ApiBody({ type: AcceptInvitationDto })
  @ApiCreatedResponse({ schema: { example: { success: true } } })
  @ApiBadRequestResponse({
    description:
      'Wrong, used, expired or revoked code, or an address already used (same answer); no password nor passkey; no email for a shared link; passkey verification failed.',
  })
  @ApiTooManyRequestsResponse()
  async accept(
    @Body() dto: AcceptInvitationDto,
    @Res() reply: FastifyReply,
    @Headers('user-agent') userAgent?: string,
  ) {
    const tokens = await this.invitations.accept(dto, userAgent)
    setSessionCookies(reply, tokens)
    await reply.status(201).send({ success: true })
  }
}
