import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Put,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { TokenAccess, JwtGuard } from '#/auth'
import { RequiresModule } from '#/database/request-scope/requires-module.decorator'
import { TransactionDto, TransactionsService } from '#/transactions'
import { RecurringShareInfoDto } from '#/recurring'
import { ReplaceSharesDto, SetRecurringShareDto } from './dto/owed.dto'
import { OwedService } from './owed.service'

const ID_PARAM = { name: 'id', type: String, format: 'uuid' } as const

/**
 * Shares set from elsewhere: an expense's (« J’ai payé pour quelqu’un ») and
 * a recurring item's.
 */
@ApiTags('Owed')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@RequiresModule('shared-expenses')
@Controller()
export class OwedLinksController {
  constructor(
    private readonly owed: OwedService,
    private readonly transactions: TransactionsService,
  ) {}

  @Put('transactions/:id/shares')
  @ApiOperation({
    summary: 'Set who an expense is shared with',
    description:
      '« J’ai payé pour quelqu’un »: everyone listed gets or keeps a share of that amount, the others lose theirs (refused once partly repaid or let go). An empty list stops sharing it. Session only.',
  })
  @ApiParam(ID_PARAM)
  @ApiBody({ type: ReplaceSharesDto })
  @ApiOkResponse({ type: TransactionDto })
  @ApiBadRequestResponse({
    description:
      'Not an expense paid from an account, shares above the expense, or a share below what was repaid on it.',
  })
  @ApiConflictResponse({ description: 'Removing a share repaid or let go.' })
  @ApiNotFoundResponse({ description: 'Unknown transaction or contact.' })
  async replaceShares(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReplaceSharesDto,
  ): Promise<TransactionDto> {
    await this.owed.replaceShares(id, dto)
    return this.transactions.findOne(id)
  }

  @Put('recurring/:id/share')
  @TokenAccess('write')
  @ApiOperation({
    summary: 'Share a recurring item',
    description:
      'Each charge of a confirmed recurring debit booked from `from` on gets the contact’s share (a rate or an amount), unless it has its own; changing the share changes later charges only. Open to write tokens (MCP `review_subscriptions`, #930); stopping it stays session-only.',
  })
  @ApiParam(ID_PARAM)
  @ApiBody({ type: SetRecurringShareDto })
  @ApiOkResponse({ type: RecurringShareInfoDto })
  @ApiBadRequestResponse({
    description: 'Not a confirmed debit, or both a rate and an amount.',
  })
  @ApiNotFoundResponse({ description: 'Unknown item or contact.' })
  setRecurringShare(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetRecurringShareDto,
  ): Promise<RecurringShareInfoDto> {
    return this.owed.setRecurringShare(id, dto)
  }

  @Delete('recurring/:id/share')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Stop sharing a recurring item',
    description: 'The shares already made stay. Session only.',
  })
  @ApiParam(ID_PARAM)
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: 'Unknown item.' })
  async clearRecurringShare(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.owed.clearRecurringShare(id)
  }
}
