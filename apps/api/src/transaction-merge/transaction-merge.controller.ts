import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { JwtGuard, TokenAccess } from '#/auth'
import { TransactionDto } from '#/transactions'
import {
  MergeCandidatesDto,
  MergePreviewDto,
  MergeTransactionDto,
} from './transaction-merge.dto'
import { TransactionMergeService } from './transaction-merge.service'

/** « Fusionner avec l'opération de la banque » (an expected charge left). */
@ApiTags('Transactions')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@Controller('transactions')
export class TransactionMergeController {
  constructor(private readonly merges: TransactionMergeService) {}

  @Get(':id/merge')
  @ApiOperation({
    summary: 'Bank rows an expected charge may be merged with',
    description:
      'For an expected charge (« Prévu ») an import did not replace: the bank rows of the same account and amount, at most 5 days away, that replace nothing yet, the likeliest first. Nothing is written.',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiOkResponse({ type: MergeCandidatesDto })
  @ApiBadRequestResponse({ description: 'Not an expected charge.' })
  @ApiNotFoundResponse()
  candidates(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<MergeCandidatesDto> {
    return this.merges.candidates(id)
  }

  @Get(':id/merge/:transactionId')
  @ApiOperation({
    summary: 'Preview the merge of an expected charge with a bank row',
    description:
      'What the bank row keeps, what it takes over from the expected charge, and the values that differ. Nothing is written.',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiParam({ name: 'transactionId', type: String, format: 'uuid' })
  @ApiOkResponse({ type: MergePreviewDto })
  @ApiBadRequestResponse({
    description: 'Not an expected charge, or not one of its candidates.',
  })
  @ApiNotFoundResponse()
  preview(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
  ): Promise<MergePreviewDto> {
    return this.merges.preview(id, transactionId)
  }

  @Post(':id/merge')
  @HttpCode(200)
  @TokenAccess('write')
  @ApiOperation({
    summary: 'Merge an expected charge into its bank row',
    description:
      'In one database transaction: the bank row keeps its amount, day and label and takes over the category and split, note, shares with their repayments, subscription, envelope, receipt and « exceptionnelle » flag; the expected charge goes and is never created again. Open to write tokens (MCP `merge_expected`).',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiBody({ type: MergeTransactionDto })
  @ApiOkResponse({ type: TransactionDto, description: 'The bank row kept.' })
  @ApiBadRequestResponse({
    description: 'Not an expected charge, or not one of its candidates.',
  })
  @ApiConflictResponse({
    description:
      'One of the two months is closed, a value that differs has no choice, or both have a share already repaid; nothing is saved.',
  })
  @ApiNotFoundResponse()
  merge(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MergeTransactionDto,
  ): Promise<TransactionDto> {
    return this.merges.merge(id, dto)
  }
}
