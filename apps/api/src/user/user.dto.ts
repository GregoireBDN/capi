import { ApiPropertyOptional } from '@nestjs/swagger'
import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator'
import { themeEnum } from '#/user/user.schema'

const THEMES = themeEnum.enumValues

/**
 * Profile changes the owner may make to their own account. Email and password
 * are not here: they only change through the auth flows.
 */
export class UpdateProfileDto {
  @ApiPropertyOptional({ type: String, minLength: 1, maxLength: 255 })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name?: string

  @ApiPropertyOptional({ enum: THEMES })
  @IsOptional()
  @IsIn(THEMES)
  theme?: (typeof THEMES)[number]
}
