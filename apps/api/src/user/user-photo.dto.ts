import { ApiProperty } from '@nestjs/swagger'
import { IsString, MaxLength } from 'class-validator'

/** Base64 of a 48 KiB JPEG, with room for a `data:` prefix. */
const IMAGE_MAX_LENGTH = 70_000

export class UserPhotoDto {
  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'The photo as a JPEG data URL (`data:image/jpeg;base64,…`), null when the account has none.',
  })
  image!: string | null
}

export class SetUserPhotoDto {
  @ApiProperty({
    type: String,
    maxLength: IMAGE_MAX_LENGTH,
    description:
      'A square JPEG (32 to 1024 px a side, at most 48 KiB) in base64 or as a data URL. Its metadata (EXIF, XMP, comments) is dropped.',
  })
  @IsString()
  @MaxLength(IMAGE_MAX_LENGTH)
  image!: string
}
