import { Controller, Get, Query, UseGuards } from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
  PickType,
} from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { IsInt, IsOptional, IsUUID, Max, Min, NotEquals } from 'class-validator'
import { JwtGuard } from '#/auth'
import { DatabaseService } from '#/database/database.service'
import { RequiresModule } from '#/database/request-scope/requires-module.decorator'
import { RepaymentOptionsDto } from './dto/repayment-options.dto'
import { LinkedService } from './linked/linked.service'
import { transferOptions } from './transfer-options'

/** Bound on a transfer: 10 000 000 000 € in cents. */
const MAX_TRANSFER_CENTS = 1_000_000_000_000

class TransferOptionsQueryDto {
  @ApiProperty({
    type: 'integer',
    description: 'Signed cents: money in repays the owner, money out repays.',
  })
  @Type(() => Number)
  @IsInt()
  @NotEquals(0)
  @Min(-MAX_TRANSFER_CENTS)
  @Max(MAX_TRANSFER_CENTS)
  amountCents!: number

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    description: 'Whose open items to list; by default who owes the most.',
  })
  @IsOptional()
  @IsUUID()
  contactId?: string
}

/** What a transfer not written yet can repay. */
export class TransferOptionsDto extends PickType(RepaymentOptionsDto, [
  'direction',
  'amountCents',
  'availableCents',
  'contacts',
  'contactId',
  'items',
  'suggestion',
  'exact',
] as const) {}

/**
 * What a row of a statement can repay before it is added (#1833): the same
 * lists as `GET /receivables/repayment-options`, from its amount alone.
 */
@ApiTags('Owed')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@RequiresModule('shared-expenses')
@Controller('receivables')
export class TransferOptionsController {
  constructor(
    private readonly database: DatabaseService,
    private readonly linked: LinkedService,
  ) {}

  @Get('repayment-options/amount')
  @ApiOperation({
    summary: 'What a transfer not written yet can repay',
    description:
      'For a row of a statement’s preview: the people with something open that way, one person’s open items oldest first, and the suggestion to tick. What is chosen goes in the commit’s `rowEdits`.',
  })
  @ApiQuery({ type: TransferOptionsQueryDto })
  @ApiOkResponse({ type: TransferOptionsDto })
  @ApiBadRequestResponse({ description: 'No amount, or an amount of zero.' })
  options(
    @Query() { amountCents, contactId }: TransferOptionsQueryDto,
  ): Promise<TransferOptionsDto> {
    return transferOptions(
      { db: this.database.db, linked: this.linked },
      { amountCents, availableCents: Math.abs(amountCents), labels: [] },
      { contactId },
    )
  }
}
