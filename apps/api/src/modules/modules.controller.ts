import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common'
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
import { CurrentUser } from '#/auth/decorators/current-user.decorator'
import { JwtGuard } from '#/auth/guards/jwt.guard'
import type { RequestUser } from '#/auth/request-user'
import { ModulesDto, SwitchedModulesDto, SwitchModuleDto } from './modules.dto'
import { ModulesService } from './modules.service'

/**
 * The modules each user switches on and off (ADR 0013, #980; their screen,
 * Réglages › Modules: #981). Tokens read them; switching is session only
 * (no `@TokenAccess('write')`).
 */
@ApiTags('Modules')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@Controller('modules')
export class ModulesController {
  constructor(private readonly modules: ModulesService) {}

  @Get()
  @ApiOperation({
    summary: 'Which modules are on',
    description:
      'Every module, on or off for the signed-in user: what they switched, else the module’s default.',
  })
  @ApiOkResponse({ type: ModulesDto })
  list(@CurrentUser() user: RequestUser): Promise<ModulesDto> {
    return this.modules.list(user.sub)
  }

  @Patch()
  @ApiOperation({
    summary: 'Switch a module on or off',
    description:
      'On also switches on what it depends on; off also switches off what depends on it. Hides or shows, never deletes or recomputes anything.',
  })
  @ApiBody({ type: SwitchModuleDto })
  @ApiOkResponse({ type: SwitchedModulesDto })
  @ApiBadRequestResponse({ description: 'An unknown module.' })
  @ApiNotFoundResponse({ description: 'An admin account (no modules).' })
  switch(
    @CurrentUser() user: RequestUser,
    @Body() body: SwitchModuleDto,
  ): Promise<SwitchedModulesDto> {
    return this.modules.switch(user.sub, body.id, body.enabled)
  }
}
