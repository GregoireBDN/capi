import { ApiProperty } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  Max,
  Min,
  ValidateNested,
} from 'class-validator'
import {
  keysOf,
  USAGE_BLOCKS,
  USAGE_CAUSES,
  USAGE_GESTURES,
  USAGE_MAX_BLOCKAGES,
  USAGE_MAX_SECONDS,
  USAGE_PLATFORMS,
  USAGE_SCREENS,
  type UsageBlock,
  type UsageCause,
  type UsageGesture,
  type UsagePlatform,
  type UsageScreen,
} from '@capi/shared/usage'

const SCREENS = keysOf(USAGE_SCREENS)
const GESTURES = keysOf(USAGE_GESTURES)
const BLOCKS = keysOf(USAGE_BLOCKS)
const CAUSES = keysOf(USAGE_CAUSES)

/** What stopped the tester: three names from closed lists, no text. */
export class UsageBlockageDto {
  @IsIn(BLOCKS)
  @ApiProperty({ enum: BLOCKS })
  block!: UsageBlock

  @IsIn(SCREENS)
  @ApiProperty({ enum: SCREENS })
  screen!: UsageScreen

  @IsIn(CAUSES)
  @ApiProperty({ enum: CAUSES })
  cause!: UsageCause
}

/**
 * What a tester's device counted since its last call (#1523). Only names
 * from closed lists and seconds: any other value is refused.
 */
export class RecordUsageDto {
  @IsIn(USAGE_PLATFORMS)
  @ApiProperty({ enum: USAGE_PLATFORMS })
  platform!: UsagePlatform

  @IsInt()
  @Min(0)
  @Max(USAGE_MAX_SECONDS)
  @ApiProperty({
    type: 'integer',
    minimum: 0,
    maximum: USAGE_MAX_SECONDS,
    description: 'Seconds Capi was in front since the last call.',
  })
  seconds!: number

  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(SCREENS.length)
  @IsIn(SCREENS, { each: true })
  @ApiProperty({
    enum: SCREENS,
    isArray: true,
    description: 'Pages opened for the first time this week on this device.',
  })
  screens!: UsageScreen[]

  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(GESTURES.length)
  @IsIn(GESTURES, { each: true })
  @ApiProperty({
    enum: GESTURES,
    isArray: true,
    description: 'Gestures done for the first time this week on this device.',
  })
  gestures!: UsageGesture[]

  @IsArray()
  @ArrayMaxSize(USAGE_MAX_BLOCKAGES)
  @ValidateNested({ each: true })
  @Type(() => UsageBlockageDto)
  @ApiProperty({ type: [UsageBlockageDto], maxItems: USAGE_MAX_BLOCKAGES })
  blockages!: UsageBlockageDto[]
}

export class UsageRefusalDto {
  @IsBoolean()
  @ApiProperty({
    type: Boolean,
    description: 'True: nothing of theirs is counted any more.',
  })
  refused!: boolean
}
