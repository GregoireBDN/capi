import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Transform, Type } from 'class-transformer'
import {
  IsNumber,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator'

/** Address suggestions and road distance of a trip (#1125). */

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value

/** Shortest text worth asking about. */
export const PLACE_TEXT_MIN = 3
/** Longest address text sent. */
export const PLACE_TEXT_MAX = 200

export class PlacesInputDto {
  @ApiProperty({
    type: String,
    minLength: PLACE_TEXT_MIN,
    maxLength: PLACE_TEXT_MAX,
    description: 'What was typed; sent to IGN as is, never stored or logged.',
  })
  @Transform(trim)
  @IsString()
  @MinLength(PLACE_TEXT_MIN)
  @MaxLength(PLACE_TEXT_MAX)
  text!: string
}

export class PointDto {
  @ApiProperty({ type: Number, minimum: -180, maximum: 180 })
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-180)
  @Max(180)
  lon!: number

  @ApiProperty({ type: Number, minimum: -90, maximum: 90 })
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-90)
  @Max(90)
  lat!: number
}

export class PlaceDto extends PointDto {
  @ApiProperty({ type: String, example: '8 Rue de la Paix 75002 Paris' })
  label!: string
}

export class PlacesDto {
  @ApiProperty({ type: [PlaceDto] })
  places!: PlaceDto[]

  @ApiProperty({
    type: Boolean,
    description: 'False when IGN could not be asked: the km stay to type.',
  })
  available!: boolean
}

export class RoadKmInputDto {
  @ApiProperty({ type: PointDto })
  @ValidateNested()
  @Type(() => PointDto)
  from!: PointDto

  @ApiProperty({ type: PointDto })
  @ValidateNested()
  @Type(() => PointDto)
  to!: PointDto
}

export class RoadKmDto {
  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Road km by car, one way; null when IGN gave none.',
  })
  km!: number | null

  @ApiPropertyOptional({
    enum: ['unavailable', 'no_route'],
    description: 'Why there is no km.',
  })
  failure?: 'unavailable' | 'no_route'
}
