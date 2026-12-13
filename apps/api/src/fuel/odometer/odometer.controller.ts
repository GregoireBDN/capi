import { RequiresModule } from '#/database/request-scope/requires-module.decorator'
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Put,
  UseGuards,
} from '@nestjs/common'
import {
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
import { JwtGuard } from '#/auth'
import { OdometerDto, OdometerInputDto } from './odometer.dto'
import { OdometerService } from './odometer.service'

const FILL = { name: 'transactionId', type: String, format: 'uuid' } as const

/** « Compteur » of a fill in the editor (#965). Session only. */
@ApiTags('Fuel')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@RequiresModule('fuel')
@Controller('fuel')
export class OdometerController {
  constructor(private readonly odometer: OdometerService) {}

  @Get('fills/:transactionId/odometer')
  @ApiOperation({ summary: 'The odometer read at a fill' })
  @ApiParam(FILL)
  @ApiOkResponse({ type: OdometerDto })
  @ApiNotFoundResponse({ description: 'Not a fill of a fuel pot.' })
  get(
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
  ): Promise<OdometerDto> {
    return this.odometer.get(transactionId)
  }

  @Put('fills/:transactionId/odometer')
  @ApiOperation({
    summary: 'Type the odometer read at a fill',
    description: 'Optional, never asked; null takes it away.',
  })
  @ApiParam(FILL)
  @ApiBody({ type: OdometerInputDto })
  @ApiOkResponse({ type: OdometerDto })
  @ApiNotFoundResponse({ description: 'Not a fill of a fuel pot.' })
  @ApiConflictResponse({
    description: 'Lower than an earlier reading of the same car.',
  })
  set(
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
    @Body() dto: OdometerInputDto,
  ): Promise<OdometerDto> {
    return this.odometer.set(transactionId, dto.km)
  }
}
