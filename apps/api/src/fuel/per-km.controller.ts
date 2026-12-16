import { RequiresModule } from '#/database/request-scope/requires-module.decorator'
import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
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
import { FuelMonthsDto } from './dto/fuel.dto'
import {
  AwayInputDto,
  ExtraTripInputDto,
  HabitDto,
  HabitInputDto,
  UpdateHabitDto,
} from './dto/per-km.dto'
import { PerKmService } from './per-km.service'

const ID = { name: 'id', type: String, format: 'uuid' } as const
const CLOSED = { description: 'That month is already shared out.' }

/**
 * « Au km » (#964): habitual trips and the month's exceptions. Session
 * only, like the rest of « Essence », but for the two exceptions the MCP's
 * `note_fuel_trip` notes (#1155).
 */
@ApiTags('Fuel')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@RequiresModule('fuel')
@Controller('fuel')
export class PerKmController {
  constructor(private readonly perKm: PerKmService) {}

  @Post('shares/:id/habits')
  @ApiOperation({ summary: 'Declare a habitual trip' })
  @ApiParam(ID)
  @ApiBody({ type: HabitInputDto })
  @ApiOkResponse({ type: HabitDto })
  @ApiBadRequestResponse({ description: 'Not a car of this share.' })
  @ApiNotFoundResponse()
  addHabit(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: HabitInputDto,
  ): Promise<HabitDto> {
    return this.perKm.addHabit(id, dto)
  }

  @Patch('habits/:id')
  @ApiOperation({ summary: 'Change a habitual trip' })
  @ApiParam(ID)
  @ApiBody({ type: UpdateHabitDto })
  @ApiOkResponse({ type: HabitDto })
  @ApiBadRequestResponse({ description: 'Not a car of this share.' })
  @ApiNotFoundResponse()
  updateHabit(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateHabitDto,
  ): Promise<HabitDto> {
    return this.perKm.updateHabit(id, dto)
  }

  @Delete('habits/:id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Remove a habitual trip',
    description: 'The months shared out keep what they were.',
  })
  @ApiParam(ID)
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  async removeHabit(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.perKm.removeHabit(id)
  }

  @Post('shares/:id/extras')
  @TokenAccess('write')
  @ApiOperation({
    summary: 'Note a habitual trip made once more this month',
    description: '« + trajet », maybe in the other car. Returns the months.',
  })
  @ApiParam(ID)
  @ApiBody({ type: ExtraTripInputDto })
  @ApiOkResponse({ type: FuelMonthsDto })
  @ApiBadRequestResponse({
    description: 'Not a trip or car of this share, or a future month.',
  })
  @ApiConflictResponse(CLOSED)
  async addExtra(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ExtraTripInputDto,
  ): Promise<FuelMonthsDto> {
    return { months: await this.perKm.addExtra(id, dto) }
  }

  @Delete('extras/:id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Remove a « + trajet »' })
  @ApiParam(ID)
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  @ApiConflictResponse(CLOSED)
  async removeExtra(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.perKm.removeExtra(id)
  }

  @Post('shares/:id/away')
  @TokenAccess('write')
  @ApiOperation({
    summary: 'Note a month without car for one of the two',
    description: '« Pas de voiture ce mois ». Returns the months.',
  })
  @ApiParam(ID)
  @ApiBody({ type: AwayInputDto })
  @ApiOkResponse({ type: FuelMonthsDto })
  @ApiBadRequestResponse({ description: 'A future month.' })
  @ApiConflictResponse(CLOSED)
  async addAway(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AwayInputDto,
  ): Promise<FuelMonthsDto> {
    return { months: await this.perKm.addAway(id, dto) }
  }

  @Delete('away/:id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Remove a « Pas de voiture ce mois »' })
  @ApiParam(ID)
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  @ApiConflictResponse(CLOSED)
  async removeAway(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.perKm.removeAway(id)
  }
}
