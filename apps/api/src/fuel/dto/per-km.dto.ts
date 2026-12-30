import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Transform } from 'class-transformer'
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator'
import { IsOmittable } from '#/common/omittable'
import { FUEL_DRIVERS } from '#/database/schema'
import type { FuelDriver } from '#/database/schema'
import {
  HABIT_NAME_MAX,
  HABIT_TIMES_MAX,
  TOLL_CENTS_MAX,
  TRIP_KM_MAX,
} from '../fuel.schema'

/** « Au km » (#964): habitual trips and the month's exceptions. */

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value

const WHO = {
  enum: FUEL_DRIVERS,
  enumName: 'FuelDriver',
  description: 'The owner (`me`) or the contact.',
}
const KM = { type: 'integer', minimum: 1, maximum: TRIP_KM_MAX } as const
const TIMES = {
  type: 'integer',
  minimum: 0,
  maximum: HABIT_TIMES_MAX,
  description: 'Times a month.',
} as const
const TOLL = {
  type: 'integer',
  minimum: 0,
  maximum: TOLL_CENTS_MAX,
  nullable: true,
  description: 'The toll of one trip, in cents, typed (#1125). Null: none.',
} as const
const MONTH = { type: String, example: '2026-11' } as const

export class HabitDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String })
  name!: string

  @ApiProperty(WHO)
  driver!: FuelDriver

  @ApiProperty({ type: String, format: 'uuid', description: 'Its usual car.' })
  carId!: string

  @ApiProperty(KM)
  km!: number

  @ApiProperty(TIMES)
  timesPerMonth!: number

  @ApiProperty(TOLL)
  tollCents!: number | null
}

export class HabitInputDto {
  @ApiProperty({ type: String, maxLength: HABIT_NAME_MAX })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(HABIT_NAME_MAX)
  name!: string

  @ApiProperty(WHO)
  @IsIn(FUEL_DRIVERS)
  driver!: FuelDriver

  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  carId!: string

  @ApiProperty(KM)
  @IsInt()
  @Min(1)
  @Max(TRIP_KM_MAX)
  km!: number

  @ApiProperty(TIMES)
  @IsInt()
  @Min(0)
  @Max(HABIT_TIMES_MAX)
  timesPerMonth!: number

  @ApiPropertyOptional(TOLL)
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(0)
  @Max(TOLL_CENTS_MAX)
  tollCents?: number | null
}

export class UpdateHabitDto {
  @ApiPropertyOptional({ type: String, maxLength: HABIT_NAME_MAX })
  @IsOmittable()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(HABIT_NAME_MAX)
  name?: string

  @ApiPropertyOptional(WHO)
  @IsOmittable()
  @IsIn(FUEL_DRIVERS)
  driver?: FuelDriver

  @ApiPropertyOptional({ type: String, format: 'uuid' })
  @IsOmittable()
  @IsUUID()
  carId?: string

  @ApiPropertyOptional(KM)
  @IsOmittable()
  @IsInt()
  @Min(1)
  @Max(TRIP_KM_MAX)
  km?: number

  @ApiPropertyOptional(TIMES)
  @IsOmittable()
  @IsInt()
  @Min(0)
  @Max(HABIT_TIMES_MAX)
  timesPerMonth?: number

  @ApiPropertyOptional(TOLL)
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(0)
  @Max(TOLL_CENTS_MAX)
  tollCents?: number | null
}

export class ExtraTripInputDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  habitId!: string

  @ApiProperty(MONTH)
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  month!: string

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Another car than the habit’s; null: its own.',
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  carId?: string | null
}

export class AwayInputDto {
  @ApiProperty(MONTH)
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  month!: string

  @ApiProperty(WHO)
  @IsIn(FUEL_DRIVERS)
  driver!: FuelDriver
}

export class ExtraTripDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String, format: 'uuid' })
  habitId!: string

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  carId!: string | null
}

export class AwayDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty(WHO)
  driver!: FuelDriver
}

/** How an « Au km » month splits. */
export class PerKmDto {
  @ApiProperty({ type: 'integer', description: 'The owner’s km.' })
  ownerKm!: number

  @ApiProperty({ type: 'integer', description: 'The contact’s km.' })
  contactKm!: number

  @ApiProperty({
    type: 'integer',
    description:
      '« Vérifier au compteur » (#965): km read but not declared, split half and half (in `ownerKm` and `contactKm`).',
  })
  undeclaredKm!: number

  @ApiProperty({ type: [ExtraTripDto], description: '« + trajet ».' })
  extras!: ExtraTripDto[]

  @ApiProperty({ type: [AwayDto], description: '« Pas de voiture ».' })
  away!: AwayDto[]
}
