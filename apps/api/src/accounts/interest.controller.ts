import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Put,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiCookieAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { JwtGuard, TokenAccess } from '#/auth'
import { AccountInterestDto, SetSavingsRateDto } from './dto/interest.dto'
import { InterestService } from './interest.service'

const ID_PARAM = { name: 'id', type: String, format: 'uuid' } as const
const DATE_PARAM = {
  name: 'date',
  type: String,
  format: 'date',
  description: 'First day the rate applies.',
} as const

/** The rate of a savings account and its interest this year (#2001). */
@ApiTags('Accounts')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@ApiNotFoundResponse()
@UseGuards(JwtGuard)
@Controller('accounts')
export class InterestController {
  constructor(private readonly interestService: InterestService) {}

  @Get(':id/interest')
  @ApiOperation({
    summary: 'This year’s interest of a savings account',
    description:
      'Savings accounts only (400 otherwise). Counted by half-months on the balances Capi knows, with the rates typed, before tax; the days to come carry today’s balance. Information only: never in a balance or a statistic.',
  })
  @ApiParam(ID_PARAM)
  @ApiOkResponse({ type: AccountInterestDto })
  @ApiBadRequestResponse({ description: 'Not a savings account.' })
  interest(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AccountInterestDto> {
    return this.interestService.interest(id)
  }

  @Put(':id/interest-rates/:date')
  @TokenAccess('none')
  @ApiOperation({
    summary: 'Set the rate of a savings account from a day on',
    description:
      'Replaces the rate of the same day; the rates of the other days stay. Session only.',
  })
  @ApiParam(ID_PARAM)
  @ApiParam(DATE_PARAM)
  @ApiBody({ type: SetSavingsRateDto })
  @ApiOkResponse({ type: AccountInterestDto })
  @ApiBadRequestResponse({
    description: 'Not a savings account, or an invalid rate or date.',
  })
  setRate(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('date') date: string,
    @Body() dto: SetSavingsRateDto,
  ): Promise<AccountInterestDto> {
    return this.interestService.setRate(id, date, dto.bps)
  }

  @Delete(':id/interest-rates/:date')
  @TokenAccess('none')
  @ApiOperation({
    summary: 'Remove the rate that starts on a day',
    description: 'The rate before it applies again. Session only.',
  })
  @ApiParam(ID_PARAM)
  @ApiParam(DATE_PARAM)
  @ApiOkResponse({ type: AccountInterestDto })
  @ApiBadRequestResponse({
    description: 'Not a savings account, or an invalid date.',
  })
  removeRate(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('date') date: string,
  ): Promise<AccountInterestDto> {
    return this.interestService.removeRate(id, date)
  }
}
