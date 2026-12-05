import { Controller, Get, UseGuards } from '@nestjs/common'
import {
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { JwtGuard } from '#/auth/guards/jwt.guard'
import { DatabaseAccessesDto } from './transparency.dto'
import { TransparencyService } from './transparency.service'

/** Réglages › Vos données ici › Transparence (#743). */
@ApiTags('Transparency')
@Controller('transparency')
@UseGuards(JwtGuard)
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
export class TransparencyController {
  constructor(private readonly transparency: TransparencyService) {}

  @Get('database-accesses')
  @ApiOperation({
    summary: 'Direct accesses to the database by the operator',
    description:
      "Every sign-in to the database that is not the app's, the deploys' or the nightly backup's, over the last 12 months: when and what kind, nothing else. The same for every user.",
  })
  @ApiOkResponse({ type: DatabaseAccessesDto })
  databaseAccesses(): Promise<DatabaseAccessesDto> {
    return this.transparency.databaseAccesses()
  }
}
