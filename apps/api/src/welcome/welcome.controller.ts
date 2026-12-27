import { Controller, Get, UseGuards } from '@nestjs/common'
import {
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { JwtGuard } from '#/auth'
import { WelcomeSummaryDto } from './dto/welcome.dto'
import { WelcomeService } from './welcome.service'

@ApiTags('Welcome')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@Controller('welcome')
export class WelcomeController {
  constructor(private readonly welcome: WelcomeService) {}

  @Get('summary')
  @ApiOperation({
    summary: 'What the welcome says about a first import (« Ton mois »)',
    description:
      'The last complete month with operations (else the latest partial one): its expenses and their three biggest categories, what comes back every month, what went to savings, and the needs Capi can already answer. Transfers between the user’s own accounts are never an expense. Everything is null or empty before the first import; no label of an operation is returned.',
  })
  @ApiOkResponse({ type: WelcomeSummaryDto })
  summary(): Promise<WelcomeSummaryDto> {
    return this.welcome.summary()
  }
}
