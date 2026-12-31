import { ApiProperty } from '@nestjs/swagger'
import {
  SHOWN_DATABASE_ACCESS_KINDS,
  type DatabaseAccessKind,
} from './database-access.schema'

type ShownKind = (typeof SHOWN_DATABASE_ACCESS_KINDS)[number]

/** One direct access to the database (#743): when and what kind, nothing else. */
export class DatabaseAccessDto {
  @ApiProperty({ type: String, format: 'date-time' })
  at!: string

  @ApiProperty({
    enum: SHOWN_DATABASE_ACCESS_KINDS,
    enumName: 'DatabaseAccessKind',
    description:
      '`direct`: someone signed in to the database by hand; `dump`: a copy of the database outside the nightly backup.',
  })
  kind!: Extract<DatabaseAccessKind, ShownKind>
}

/** Réglages › Confidentialité › Accès de Capi (#743). */
export class DatabaseAccessesDto {
  @ApiProperty({
    type: Boolean,
    description:
      'Whether this server records the accesses (Postgres 17 and the API signing in as `capi_app`). When false, the list is empty and means nothing.',
  })
  recorded!: boolean

  @ApiProperty({
    type: Number,
    description: 'How far back the list goes, in months.',
  })
  months!: number

  @ApiProperty({ type: [DatabaseAccessDto], description: 'Newest first.' })
  accesses!: DatabaseAccessDto[]
}
