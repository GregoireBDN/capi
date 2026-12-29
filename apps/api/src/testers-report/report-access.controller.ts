import { Body, Controller, Get, HttpCode, Put, UseGuards } from '@nestjs/common'
import {
  ApiBody,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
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
import { ReportAccessService } from './report-access.service'
import { ReportAccessDto } from './testers-report.dto'

/** The admin's switch « Claude lit les retours » (#1701): session only. */
@ApiTags('Admin')
@WithoutOwnerScope()
@Controller('admin/testers-report')
@UseGuards(JwtGuard, AdminGuard)
@TokenAccess('none')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@ApiNotFoundResponse({
  description: 'Not an admin, or an admin without an account of their own.',
})
@ApiForbiddenResponse({ description: 'Called with an access token.' })
export class ReportAccessController {
  constructor(private readonly access: ReportAccessService) {}

  @Get()
  @ApiOperation({
    summary: "Whether the owner's Claude reads the testers' report (admin)",
  })
  @ApiOkResponse({ type: ReportAccessDto })
  async read(@CurrentUser() admin: RequestUser): Promise<ReportAccessDto> {
    return { open: await this.access.isOpen(admin.sub) }
  }

  @Put()
  @HttpCode(204)
  @ApiOperation({
    summary: "Open or close the testers' report to the owner's account (admin)",
  })
  @ApiBody({ type: ReportAccessDto })
  @ApiNoContentResponse()
  async set(
    @CurrentUser() admin: RequestUser,
    @Body() { open }: ReportAccessDto,
  ): Promise<void> {
    await this.access.set(admin.sub, open)
  }
}
