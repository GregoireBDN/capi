import { ApiProperty } from '@nestjs/swagger'
import { IsBoolean, IsIn } from 'class-validator'
import { MODULE_IDS, type ModuleId } from '@capi/shared/modules'

/** One module, on or off for the signed-in user. */
export class ModuleStateDto {
  @ApiProperty({ enum: MODULE_IDS, enumName: 'ModuleId' })
  id!: ModuleId

  @ApiProperty({ type: Boolean, description: 'On for this user.' })
  enabled!: boolean
}

/** Every module, in the registry's order. */
export class ModulesDto {
  @ApiProperty({
    type: [ModuleStateDto],
    description: 'Empty for an admin account, which has no modules.',
  })
  modules!: ModuleStateDto[]

  @ApiProperty({
    type: [String],
    description:
      'The MCP tools of the modules that are off: the MCP server hides and refuses them (#982).',
  })
  mcpToolsOff!: string[]
}

/** Switch one module on or off. */
export class SwitchModuleDto {
  @ApiProperty({ enum: MODULE_IDS, enumName: 'ModuleId' })
  @IsIn(MODULE_IDS)
  id!: ModuleId

  @ApiProperty({ type: Boolean })
  @IsBoolean()
  enabled!: boolean
}

/** Every module after a switch, and the ones it moved. */
export class SwitchedModulesDto extends ModulesDto {
  @ApiProperty({
    enum: MODULE_IDS,
    enumName: 'ModuleId',
    isArray: true,
    description:
      'The modules whose state changed: the one switched, plus what it depends on (switched on) or what depends on it (switched off).',
  })
  changed!: ModuleId[]
}
