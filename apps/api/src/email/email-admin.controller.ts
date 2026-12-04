import {
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Post,
  UseGuards,
} from '@nestjs/common'
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { TokenAccess } from '#/auth/access-tokens/token-access.decorator'
import { CurrentUser } from '#/auth/decorators/current-user.decorator'
import { JwtGuard } from '#/auth/guards/jwt.guard'
import type { RequestUser } from '#/auth/request-user'
import { WithoutOwnerScope } from '#/database/request-scope/owner-scope.interceptor'
import { THROTTLE_LIMITS, THROTTLE_TTL } from '#/throttle.config'
import { EmailStatusDto, EmailTestResultDto } from './email-admin.dto'
import { EmailAdminService } from './email-admin.service'

/**
 * The admin's test email (#677, its screen in the admin page #560): the admin checks that Capi's emails leave.
 * Session only. It reads the identity table only, and a test email may take
 * a few seconds of retries: no owner transaction is held for it.
 */
@ApiTags('Email')
@WithoutOwnerScope()
@Controller('email')
@UseGuards(JwtGuard)
@TokenAccess('none')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
export class EmailAdminController {
  constructor(private readonly admin: EmailAdminService) {}

  @Get('status')
  @ApiOperation({
    summary:
      'Whether the signed-in user administers the emails, and their setup',
  })
  @ApiOkResponse({ type: EmailStatusDto })
  @ApiForbiddenResponse({ description: 'Called with an access token.' })
  status(@CurrentUser() user: RequestUser): Promise<EmailStatusDto> {
    return this.admin.status(user.sub)
  }

  @Post('test')
  @HttpCode(200)
  @Throttle({
    default: { ttl: THROTTLE_TTL, limit: THROTTLE_LIMITS.testEmail },
  })
  @ApiOperation({
    summary: "Send a test email to the admin's own address",
    description:
      'Answers what happened: sent, failed (with the SMTP error class) or not configured.',
  })
  @ApiOkResponse({ type: EmailTestResultDto })
  @ApiForbiddenResponse({
    description: 'Not the admin, or called with an access token.',
  })
  async sendTest(
    @CurrentUser() user: RequestUser,
  ): Promise<EmailTestResultDto> {
    const result = await this.admin.sendTest(user.sub)
    if (!result) throw new ForbiddenException('Admin only')
    return result
  }
}
