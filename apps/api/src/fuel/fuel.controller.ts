import { RequiresModule } from '#/database/request-scope/requires-module.decorator'
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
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
import { JwtGuard, TokenAccess } from '#/auth'
import {
  CarDto,
  CarInputDto,
  CreateFuelShareDto,
  FillCarDto,
  FuelMonthsDto,
  FuelShareDto,
  FuelSharesDto,
  TripInputDto,
  UpdateCarDto,
  UpdateFuelShareDto,
} from './dto/fuel.dto'
import { FuelService } from './fuel.service'

const ID = { name: 'id', type: String, format: 'uuid' } as const

/**
 * « Essence » (#963): fuel shared with a contact. Session only, but for
 * reading and « J’ai pris l’autre voiture », open to a write token for the
 * MCP's `note_fuel_trip` (#1155).
 */
@ApiTags('Fuel')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@RequiresModule('fuel')
@Controller('fuel')
export class FuelController {
  constructor(private readonly fuel: FuelService) {}

  @Get('shares')
  @ApiOperation({
    summary: 'List fuel shares',
    description:
      'Réglages › Voitures: each contact fuel is shared with, the mode, the categories filling the pot, the cars and the latest month’s pot.',
  })
  @ApiOkResponse({ type: FuelSharesDto })
  list(): Promise<FuelSharesDto> {
    return this.fuel.list()
  }

  @Post('shares')
  @ApiOperation({
    summary: 'Share fuel with a contact',
    description:
      'From `startsIn` (this month by default) each month end splits the pot into « Dépenses partagées ».',
  })
  @ApiBody({ type: CreateFuelShareDto })
  @ApiOkResponse({ type: FuelShareDto })
  @ApiBadRequestResponse({
    description:
      'Unknown contact, a category that is not an expense, or a future month.',
  })
  @ApiConflictResponse({
    description:
      'Fuel is already shared with them, or a category fills another pot.',
  })
  create(@Body() dto: CreateFuelShareDto): Promise<FuelShareDto> {
    return this.fuel.create(dto)
  }

  @Patch('shares/:id')
  @ApiOperation({
    summary: 'Change a fuel share',
    description:
      'Mode, percentage or categories: the months not shared out yet follow, a month already shared out never moves.',
  })
  @ApiParam(ID)
  @ApiBody({ type: UpdateFuelShareDto })
  @ApiOkResponse({ type: FuelShareDto })
  @ApiNotFoundResponse()
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFuelShareDto,
  ): Promise<FuelShareDto> {
    return this.fuel.update(id, dto)
  }

  @Delete('shares/:id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Stop sharing fuel',
    description:
      'The share, its cars and trips go; what past month ends wrote stays in « Dépenses partagées ».',
  })
  @ApiParam(ID)
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.fuel.remove(id)
  }

  @Get('shares/:id/months')
  @ApiOperation({
    summary: 'A fuel share’s months',
    description:
      'For the person’s page, newest first: the months shared out and those to come, computed now.',
  })
  @ApiParam(ID)
  @ApiOkResponse({ type: FuelMonthsDto })
  @ApiNotFoundResponse()
  async months(@Param('id', ParseUUIDPipe) id: string): Promise<FuelMonthsDto> {
    return { months: await this.fuel.months(id) }
  }

  @Post('shares/:id/cars')
  @ApiOperation({ summary: 'Add a car to a fuel share' })
  @ApiParam(ID)
  @ApiBody({ type: CarInputDto })
  @ApiOkResponse({ type: CarDto })
  @ApiNotFoundResponse()
  addCar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CarInputDto,
  ): Promise<CarDto> {
    return this.fuel.addCar(id, dto)
  }

  @Patch('cars/:id')
  @ApiOperation({ summary: 'Change a car' })
  @ApiParam(ID)
  @ApiBody({ type: UpdateCarDto })
  @ApiOkResponse({ type: CarDto })
  @ApiNotFoundResponse()
  updateCar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCarDto,
  ): Promise<CarDto> {
    return this.fuel.updateCar(id, dto)
  }

  @Delete('cars/:id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Remove a car',
    description: 'Its fills are guessed again, its trips go.',
  })
  @ApiParam(ID)
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  async removeCar(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.fuel.removeCar(id)
  }

  @Post('shares/:id/trips')
  @TokenAccess('write')
  @ApiOperation({
    summary: 'Note a trip in the other’s car',
    description:
      '« J’ai pris l’autre voiture » (`own_car`): its km at the car’s cost move to whoever took it. Returns the share’s months.',
  })
  @ApiParam(ID)
  @ApiBody({ type: TripInputDto })
  @ApiOkResponse({ type: FuelMonthsDto })
  @ApiBadRequestResponse({
    description: 'Not a car of this share, or a future day.',
  })
  @ApiConflictResponse({ description: 'That month is already shared out.' })
  async addTrip(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TripInputDto,
  ): Promise<FuelMonthsDto> {
    return { months: await this.fuel.addTrip(id, dto) }
  }

  @Delete('trips/:id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Remove a trip in the other’s car' })
  @ApiParam(ID)
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  @ApiConflictResponse({ description: 'That month is already shared out.' })
  async removeTrip(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.fuel.removeTrip(id)
  }

  @Put('fills/:transactionId')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Pick the car of a fill',
    description: '« Voiture » in the editor; null lets Capi guess again.',
  })
  @ApiParam({ name: 'transactionId', type: String, format: 'uuid' })
  @ApiBody({ type: FillCarDto })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ description: 'Not a car of this fill’s pot.' })
  async setFillCar(
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
    @Body() dto: FillCarDto,
  ): Promise<void> {
    await this.fuel.setFillCar(transactionId, dto.carId)
  }
}
