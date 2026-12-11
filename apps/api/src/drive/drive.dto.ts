import { ApiProperty } from '@nestjs/swagger'

/** What Google Picker needs in the browser (#898). */
export class DrivePickerDto {
  @ApiProperty({
    type: Boolean,
    description: 'Drive is set up on this server.',
  })
  available!: boolean

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Google’s access to the files the person picks (`drive.file`), while it lasts; null: ask Google first.',
  })
  accessToken!: string | null

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  expiresAt!: string | null

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Picker’s API key.',
  })
  apiKey!: string | null

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'The Cloud project’s number.',
  })
  appId!: string | null
}
