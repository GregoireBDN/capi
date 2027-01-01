import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
} from 'class-validator'
import { MODULE_IDS, type ModuleId } from '@capi/shared/modules'

/** One module, on or off for the signed-in user. */
export class ModuleStateDto {
  @ApiProperty({ enum: MODULE_IDS, enumName: 'ModuleId' })
  id!: ModuleId

  @ApiProperty({ type: Boolean, description: 'On for this user.' })
  enabled!: boolean

  @ApiPropertyOptional({
    type: Boolean,
    description:
      'Not open to this account yet: off, refused by the switch, and not shown, not even as a switch.',
  })
  closed?: boolean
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

  @ApiProperty({
    type: Boolean,
    description:
      'The « Assistant IA » module is off (#1053): the MCP server lists no tool and refuses every call.',
  })
  mcpOff!: boolean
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

/** The modules a user chose at once (the welcome screen, #985). */
export class ChooseModulesDto {
  @ApiProperty({
    enum: MODULE_IDS,
    enumName: 'ModuleId',
    isArray: true,
    description:
      'The modules to have on; what they depend on comes with them, every other module is switched off.',
  })
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(MODULE_IDS.length)
  @IsIn(MODULE_IDS, { each: true })
  enabled!: ModuleId[]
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
