import { Controller, Get, UseGuards } from '@nestjs/common'
import {
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { JwtGuard } from '#/auth'
import { DatabaseService } from '#/database/database.service'
import { coverageSummary, statementYear } from './coverage'
import { CoverageDto } from './dto/coverage.dto'
import { StatementYearDto } from './dto/statement-year.dto'

@ApiTags('Coverage')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@Controller('coverage')
export class CoverageController {
  constructor(private readonly database: DatabaseService) {}

  @Get()
  @ApiOperation({
    summary: 'How far the data goes, for the month navigators',
    description:
      'The latest day with imported data, the month pages open on without a `month` parameter (the current month when it has data, else the month the data stops in) and the months that have transactions.',
  })
  @ApiOkResponse({ type: CoverageDto })
  coverage(): Promise<CoverageDto> {
    return coverageSummary(this.database.db)
  }

  @Get('statements')
  @ApiOperation({
    summary:
      'The last twelve months of bank operations, for the top of Relevés',
    description:
      'Every account together: how many operations the bank booked each month (none entered by hand) and the day of the latest one.',
  })
  @ApiOkResponse({ type: StatementYearDto })
  statements(): Promise<StatementYearDto> {
    return statementYear(this.database.db)
  }
}
