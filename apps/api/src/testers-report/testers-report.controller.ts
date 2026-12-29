import { Controller, Get, UseGuards } from '@nestjs/common'
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { CurrentUser, JwtGuard, type RequestUser } from '#/auth'
import { WithoutOwnerScope } from '#/database/request-scope/owner-scope.interceptor'
import { TestersReportDto } from './testers-report.dto'
import { TestersReportService } from './testers-report.service'

/**
 * The testers' report for the owner's Claude (#1701). Outside `/api/admin`,
 * which the public edge refuses: the owner's own account reads it, only while
 * the admin leaves it open. The figures are global, hence no owner's scope.
 */
@ApiTags('Testers report')
@WithoutOwnerScope()
@Controller('testers-report')
@UseGuards(JwtGuard)
@ApiCookieAuth('token')
@ApiBearerAuth()
@ApiUnauthorizedResponse()
@ApiNotFoundResponse({ description: 'Not open to this account.' })
export class TestersReportController {
  constructor(private readonly report: TestersReportService) {}

  @Get()
  @ApiOperation({
    summary: 'What the testers sent and how they get on',
    description:
      'Without a first name, an id or a picture; counts only for the figures. 404 unless the admin opened it to this account.',
  })
  @ApiOkResponse({ type: TestersReportDto })
  read(@CurrentUser() { sub }: RequestUser): Promise<TestersReportDto> {
    return this.report.read(sub)
  }
}
