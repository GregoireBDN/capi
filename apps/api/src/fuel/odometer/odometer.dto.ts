import { ApiProperty } from '@nestjs/swagger'
import { IsInt, Max, Min, ValidateIf } from 'class-validator'
import { ODOMETER_KM_MAX } from '../fuel.schema'

const KM = {
  type: 'integer',
  minimum: 0,
  maximum: ODOMETER_KM_MAX,
  nullable: true,
} as const

/** « Compteur » typed at a fill (#965); null takes it away. */
export class OdometerInputDto {
  @ApiProperty({ ...KM, description: 'The odometer, km; null: none.' })
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(0)
  @Max(ODOMETER_KM_MAX)
  km!: number | null
}

/** A fill's « Compteur » and its car's reading before it. */
export class OdometerDto {
  @ApiProperty({ ...KM, description: 'The odometer read at this fill.' })
  km!: number | null

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'The fill’s car (picked, else guessed).',
  })
  carId!: string | null

  @ApiProperty({
    ...KM,
    description: 'The car’s reading before this fill: the lowest it may be.',
  })
  previousKm!: number | null
}

/** A car's last two readings: real km and real cost per km (#965). */
export class CarOdometerDto {
  @ApiProperty({ type: String, format: 'date' })
  fromOn!: string

  @ApiProperty({ type: String, format: 'date' })
  toOn!: string

  @ApiProperty({ type: 'integer', description: 'km read between the two.' })
  km!: number

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description:
      'Fills after the first reading up to the second ÷ km, tenths of a cent.',
  })
  costPerKm!: number | null
}
