import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Transform } from 'class-transformer'
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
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
import { FUEL_DRIVERS, FUEL_SHARE_MODES } from '#/database/schema'
import type { FuelDriver, FuelShareMode } from '#/database/schema'
import {
  CAR_NAME_MAX,
  COST_PER_KM_MAX,
  TRIP_KM_MAX,
  WEAR_PER_KM_MAX,
} from '../fuel.schema'
import { CarOdometerDto } from '../odometer/odometer.dto'
import { HabitDto, PerKmDto } from './per-km.dto'

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value

/** Most categories feeding one pot. */
const FUEL_CATEGORIES_MAX = 10

const MODE = {
  enum: FUEL_SHARE_MODES,
  enumName: 'FuelShareMode',
  description:
    '`half`: half each; `percent`: the contact’s `contactBps`; `own_car`: each car’s fills to its usual driver, trips in the other’s car moved to the borrower; `per_km`: in proportion to each one’s habitual km × their car’s cost per km.',
}
const DRIVER = {
  enum: FUEL_DRIVERS,
  enumName: 'FuelDriver',
  description: 'Who usually drives it: the owner (`me`) or the contact.',
}
const BPS = {
  type: 'integer',
  minimum: 0,
  maximum: 10_000,
  description: '`percent` only: the contact’s share in basis points.',
} as const
const COST = {
  type: 'integer',
  minimum: 1,
  maximum: COST_PER_KM_MAX,
  nullable: true,
  description: 'Fuel per km, tenths of a cent (90 = 9 cts/km).',
} as const
const WEAR = {
  type: 'integer',
  minimum: 0,
  maximum: WEAR_PER_KM_MAX,
  nullable: true,
  description:
    'Wear per km (tyres, servicing), tenths of a cent, typed (#1125): added to the car’s cost « Au km ».',
} as const

/**
 * The share's rule, as created or changed. `categoryIds` is on each child,
 * never here: an `@IsOptional()` of a parent still applies to a child that
 * redeclares the field as required, so a creation without it passed (#1748).
 */
class FuelRuleDto {
  @ApiPropertyOptional(MODE)
  @IsOptional()
  @IsIn(FUEL_SHARE_MODES)
  mode?: FuelShareMode

  @ApiPropertyOptional({ ...BPS, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(0)
  @Max(10_000)
  contactBps?: number | null

  @ApiPropertyOptional({
    type: Boolean,
    description:
      '« Vérifier au compteur » (#965, `per_km`): km read but not declared are split half and half.',
  })
  @IsOptional()
  @IsBoolean()
  odometerCheck?: boolean
}

export class CreateFuelShareDto extends FuelRuleDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  contactId!: string

  @ApiProperty({
    type: [String],
    format: 'uuid',
    description: 'The expense categories whose expenses fill the pot.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(FUEL_CATEGORIES_MAX)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  categoryIds!: string[]

  @ApiPropertyOptional({
    type: String,
    example: '2026-11',
    description:
      'The first month split (`YYYY-MM`), the current one by default; never a future one.',
  })
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  startsIn?: string
}

export class UpdateFuelShareDto extends FuelRuleDto {
  @ApiPropertyOptional({
    type: [String],
    format: 'uuid',
    description: 'The expense categories whose expenses fill the pot.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(FUEL_CATEGORIES_MAX)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  categoryIds?: string[]
}

export class CarInputDto {
  @ApiProperty({ type: String, maxLength: CAR_NAME_MAX })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(CAR_NAME_MAX)
  name!: string

  @ApiProperty(DRIVER)
  @IsIn(FUEL_DRIVERS)
  driver!: FuelDriver

  @ApiPropertyOptional(COST)
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(COST_PER_KM_MAX)
  costPerKm?: number | null

  @ApiPropertyOptional(WEAR)
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(0)
  @Max(WEAR_PER_KM_MAX)
  wearPerKm?: number | null
}

export class UpdateCarDto {
  @ApiPropertyOptional({ type: String, maxLength: CAR_NAME_MAX })
  @IsOmittable()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(CAR_NAME_MAX)
  name?: string

  @ApiPropertyOptional(DRIVER)
  @IsOmittable()
  @IsIn(FUEL_DRIVERS)
  driver?: FuelDriver

  @ApiPropertyOptional(COST)
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(COST_PER_KM_MAX)
  costPerKm?: number | null

  @ApiPropertyOptional(WEAR)
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(0)
  @Max(WEAR_PER_KM_MAX)
  wearPerKm?: number | null
}

export class TripInputDto {
  @ApiProperty({ type: String, format: 'uuid', description: 'The car taken.' })
  @IsUUID()
  carId!: string

  @ApiProperty({ type: String, format: 'date' })
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  tripOn!: string

  @ApiProperty({ type: 'integer', minimum: 1, maximum: TRIP_KM_MAX })
  @IsInt()
  @Min(1)
  @Max(TRIP_KM_MAX)
  km!: number
}

export class FillCarDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'The car of this fill; null: let Capi guess again.',
  })
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  carId!: string | null
}

export class CarDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String })
  name!: string

  @ApiProperty(DRIVER)
  driver!: FuelDriver

  @ApiProperty(COST)
  costPerKm!: number | null

  @ApiProperty(WEAR)
  wearPerKm!: number | null

  @ApiProperty({
    ...COST,
    description:
      'The cost « Au km » uses now: measured (fills ÷ declared km of the last 3 months) once there are enough fills, else `costPerKm`.',
  })
  costNow!: number | null

  @ApiProperty({ type: Boolean, description: '`costNow` is measured.' })
  costMeasured!: boolean

  @ApiProperty({
    type: Boolean,
    description: '`costNow` is read at the odometer (#965).',
  })
  costRead!: boolean

  @ApiProperty({
    type: CarOdometerDto,
    nullable: true,
    description: 'Its last two odometer readings (#965), if any.',
  })
  odometer!: CarOdometerDto | null
}

/**
 * A month's pot as the screens draw it, for every mode: the client splits
 * it with the mode shown (Réglages › Voitures redraws as the mode changes).
 */
export class FuelPotDto {
  @ApiProperty({ type: String, example: '2026-11' })
  month!: string

  @ApiProperty({ type: 'integer', description: 'Every fill, cents.' })
  potCents!: number

  @ApiProperty({
    type: 'integer',
    description: 'Fills of the cars the contact usually drives, cents.',
  })
  contactCarCents!: number

  @ApiProperty({
    type: 'integer',
    description: 'Trips the contact made in the owner’s car, cents.',
  })
  contactTripsCents!: number

  @ApiProperty({
    type: 'integer',
    description: 'Trips the owner made in the contact’s car, cents.',
  })
  ownerTripsCents!: number

  @ApiProperty({
    type: 'integer',
    description: 'The contact’s part « Au km », cents.',
  })
  perKmContactCents!: number
}

export class FuelShareDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String, format: 'uuid' })
  contactId!: string

  @ApiProperty({ type: String })
  contactName!: string

  @ApiProperty(MODE)
  mode!: FuelShareMode

  @ApiProperty({ ...BPS, nullable: true })
  contactBps!: number | null

  @ApiProperty({ type: String, format: 'date' })
  startsOn!: string

  @ApiProperty({
    type: Boolean,
    description: '« Vérifier au compteur » (#965).',
  })
  odometerCheck!: boolean

  @ApiProperty({ type: [String], format: 'uuid' })
  categoryIds!: string[]

  @ApiProperty({ type: [CarDto] })
  cars!: CarDto[]

  @ApiProperty({ type: [HabitDto], description: 'Habitual trips (« Au km »).' })
  habits!: HabitDto[]

  @ApiProperty({
    type: FuelPotDto,
    nullable: true,
    description:
      'The latest month with fills (last month’s, else this one’s so far), drawn on top of Réglages › Voitures.',
  })
  lastPot!: FuelPotDto | null
}

export class FuelSharesDto {
  @ApiProperty({ type: [FuelShareDto] })
  shares!: FuelShareDto[]
}

export class FuelFillDto {
  @ApiProperty({ type: String, format: 'uuid' })
  transactionId!: string

  @ApiProperty({ type: String, format: 'date' })
  bookingDate!: string

  @ApiProperty({ type: 'integer', description: 'Paid, positive cents.' })
  amountCents!: number

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  carId!: string | null

  @ApiProperty({
    type: Boolean,
    description: 'The owner picked the car (else guessed).',
  })
  picked!: boolean
}

export class FuelTripDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String, format: 'uuid' })
  carId!: string

  @ApiProperty({ type: String, format: 'date' })
  tripOn!: string

  @ApiProperty({ type: 'integer' })
  km!: number

  @ApiProperty({ type: 'integer', description: 'Its cost, cents.' })
  cents!: number

  @ApiProperty(DRIVER)
  borrower!: FuelDriver
}

export class FuelMonthDto {
  @ApiProperty({ type: String, example: '2026-11' })
  month!: string

  @ApiProperty({
    type: Boolean,
    description:
      'Written: its receivables are in « Dépenses partagées », never computed again. Else what it would be now (pale on the person’s page).',
  })
  written!: boolean

  @ApiProperty(MODE)
  mode!: FuelShareMode

  @ApiProperty({ type: 'integer' })
  potCents!: number

  @ApiProperty({
    type: 'integer',
    description: 'What the contact owes; negative: what the owner owes.',
  })
  contactCents!: number

  @ApiProperty({ type: [FuelFillDto] })
  fills!: FuelFillDto[]

  @ApiProperty({ type: [FuelTripDto] })
  trips!: FuelTripDto[]

  @ApiProperty({
    type: PerKmDto,
    nullable: true,
    description: 'Its km and exceptions, « Au km » months only.',
  })
  perKm!: PerKmDto | null
}

export class FuelMonthsDto {
  @ApiProperty({ type: [FuelMonthDto], description: 'Newest first.' })
  months!: FuelMonthDto[]
}
