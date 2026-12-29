import { Controller, Get, UseGuards } from '@nestjs/common'
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { AdminGuard, JwtGuard, TokenAccess } from '#/auth'
import { WithoutOwnerScope } from '#/database/request-scope/owner-scope.interceptor'
import { AdminUsageDto } from './admin-usage.dto'
import { AdminUsageService } from './admin-usage.service'

/** The testers' figures (#1683): session only, admin only (404 otherwise). */
@ApiTags('Admin')
@WithoutOwnerScope()
@Controller('admin/usage')
@UseGuards(JwtGuard, AdminGuard)
@TokenAccess('none')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@ApiNotFoundResponse({ description: 'Not an admin.' })
@ApiForbiddenResponse({ description: 'Called with an access token.' })
export class AdminUsageController {
  constructor(private readonly usage: AdminUsageService) {}

  @Get()
  @ApiOperation({
    summary: 'How the testers get on (admin)',
    description:
      'Per tester: first name, step, days, time and blockages; pages and gestures as counts. Never an amount, a label, an account or a file name.',
  })
  @ApiOkResponse({ type: AdminUsageDto })
  read(): Promise<AdminUsageDto> {
    return this.usage.read()
  }
}
