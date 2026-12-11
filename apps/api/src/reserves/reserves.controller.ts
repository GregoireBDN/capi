import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiCookieAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { JwtGuard } from '#/auth/guards/jwt.guard'
import {
  ReservesDto,
  SetReserveAllocationDto,
  SetReservesCushionDto,
  SetReservesOrderDto,
} from './dto/reserves.dto'
import { ReservesService } from './reserves.service'

@ApiTags('Reserves')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@Controller('reserves')
export class ReservesController {
  constructor(private readonly reserves: ReservesService) {}

  @Get()
  @ApiOperation({
    summary: 'The savings plan: reserves in order and when each is full',
    description:
      'Active envelopes in the owner’s order (the cushion first by default, no target last). The monthly amount (the savings target, else the average savings of the last full months) fills the first reserve not full, the rest flowing to the next: each gets the month it will be full by. A plan only: no money moves.',
  })
  @ApiOkResponse({ type: ReservesDto })
  plan(): Promise<ReservesDto> {
    return this.reserves.plan()
  }

  @Put('order')
  @ApiOperation({ summary: 'Set the order the plan fills the reserves in' })
  @ApiBody({ type: SetReservesOrderDto })
  @ApiOkResponse({ type: ReservesDto })
  @ApiBadRequestResponse({ description: 'Invalid ids.' })
  @ApiNotFoundResponse({ description: 'An envelope is unknown or archived.' })
  setOrder(@Body() dto: SetReservesOrderDto): Promise<ReservesDto> {
    return this.reserves.setOrder(dto.envelopeIds)
  }

  @Put('cushion')
  @ApiOperation({ summary: 'Name the safety cushion envelope, or none' })
  @ApiBody({ type: SetReservesCushionDto })
  @ApiOkResponse({ type: ReservesDto })
  @ApiBadRequestResponse({ description: 'Invalid id.' })
  @ApiNotFoundResponse({ description: 'The envelope is unknown or archived.' })
  setCushion(@Body() dto: SetReservesCushionDto): Promise<ReservesDto> {
    return this.reserves.setCushion(dto.envelopeId)
  }

  @Put('allocation')
  @ApiOperation({
    summary: 'Give a reserve its own share of each month, or take it away',
    description:
      'Paid every month before the waterfall, at most what the reserve still misses; null or 0 takes it away.',
  })
  @ApiBody({ type: SetReserveAllocationDto })
  @ApiOkResponse({ type: ReservesDto })
  @ApiBadRequestResponse({ description: 'Invalid id or amount.' })
  @ApiNotFoundResponse({ description: 'The envelope is unknown or archived.' })
  setAllocation(@Body() dto: SetReserveAllocationDto): Promise<ReservesDto> {
    return this.reserves.setAllocation(dto.envelopeId, dto.monthlyCents)
  }
}
