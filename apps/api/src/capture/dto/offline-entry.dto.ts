import { ApiProperty, OmitType } from '@nestjs/swagger'
import { IsString, Matches } from 'class-validator'
import { ENTRY_KEY_PATTERN } from '#/common/entry-key'
import { CreateManualTransactionDto } from '#/transactions'
import { CapturedLineDto } from './capture.dto'

/** An expense or income noted without a connection, sent later (#1293). */
export class OfflineEntryDto extends OmitType(CreateManualTransactionDto, [
  'key',
]) {
  @ApiProperty({
    type: String,
    minLength: 8,
    maxLength: 100,
    description:
      'The phone’s own key for this entry: sending it again creates nothing more.',
  })
  @IsString()
  @Matches(ENTRY_KEY_PATTERN, {
    message: '$property must be 8 to 100 letters, digits or _ . : -',
  })
  key!: string
}

export class OfflineEntryResultDto extends CapturedLineDto {
  @ApiProperty({
    type: Boolean,
    description:
      'True when the entry waits in « Paiements notés »: the statement already holds a row like it.',
  })
  toConfirm!: boolean
}
