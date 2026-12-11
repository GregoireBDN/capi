import { Controller, Get, Query, UseGuards } from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { JwtGuard } from '#/auth/guards/jwt.guard'
import { MoneyFlowDto, MoneyFlowQueryDto } from './dto/money-flow.dto'
import { MoneyFlowService } from './money-flow.service'

@ApiTags('Money flow')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@Controller('money-flow')
export class MoneyFlowController {
  constructor(private readonly moneyFlow: MoneyFlowService) {}

  @Get()
  @ApiOperation({
    summary: 'Where a month’s money went (« Où va l’argent »)',
    description:
      'Income merged, money taken back from savings, then the blocks it went to (fixed costs, subscriptions, set aside, everyday, left), each with its categories. Transfers between the user’s own accounts are never income or expense; one-offs count.',
  })
  @ApiQuery({ type: MoneyFlowQueryDto })
  @ApiOkResponse({ type: MoneyFlowDto })
  @ApiBadRequestResponse({ description: 'Invalid month.' })
  month(@Query() query: MoneyFlowQueryDto): Promise<MoneyFlowDto> {
    return this.moneyFlow.month(query.month)
  }
}
