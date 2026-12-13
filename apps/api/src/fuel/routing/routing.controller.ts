import { RequiresModule } from '#/database/request-scope/requires-module.decorator'
import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common'
import {
  ApiBody,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { JwtGuard } from '#/auth'
import { ThrottlePerAccount } from '#/common/throttle/throttle-per-account.decorator'
import { ACCOUNT_LIMITS } from '#/throttle.config'
import {
  PlacesDto,
  PlacesInputDto,
  RoadKmDto,
  RoadKmInputDto,
} from './routing.dto'
import { RoutingService } from './routing.service'

/**
 * Km of a trip from two addresses (#1125), asked of IGN's Géoplateforme by
 * the server. POST, so that no address sits in a URL or an access log.
 * Session only, like the rest of « Essence ».
 */
@ApiTags('Fuel')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@ApiTooManyRequestsResponse()
@UseGuards(JwtGuard)
@RequiresModule('fuel')
@ThrottlePerAccount(ACCOUNT_LIMITS.routing)
@Controller('fuel')
export class RoutingController {
  constructor(private readonly routing: RoutingService) {}

  @Post('places')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Suggest addresses for a trip',
    description:
      'The typed text goes to IGN (Base Adresse Nationale); nothing is stored.',
  })
  @ApiBody({ type: PlacesInputDto })
  @ApiOkResponse({ type: PlacesDto })
  places(@Body() dto: PlacesInputDto): Promise<PlacesDto> {
    return this.routing.places(dto.text)
  }

  @Post('road-km')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Road km between two addresses',
    description:
      'By car, fastest route, one way (IGN Géoplateforme). Only the two points are sent; nothing is stored.',
  })
  @ApiBody({ type: RoadKmInputDto })
  @ApiOkResponse({ type: RoadKmDto })
  roadKm(@Body() dto: RoadKmInputDto): Promise<RoadKmDto> {
    return this.routing.roadKm(dto.from, dto.to)
  }
}
