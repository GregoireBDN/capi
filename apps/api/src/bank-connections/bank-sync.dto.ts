import { ApiProperty } from '@nestjs/swagger'
import { ImportDetailDto } from '#/imports'

export const BANK_SYNC_STATES = [
  'to_confirm',
  'up_to_date',
  'consent_ended',
] as const
export type BankSyncState = (typeof BANK_SYNC_STATES)[number]

export class BankSyncDto {
  @ApiProperty({
    enum: BANK_SYNC_STATES,
    enumName: 'BankSyncState',
    description:
      '`to_confirm`: a pending import holds what was read, to commit like a file’s; `up_to_date`: nothing the account does not have; `consent_ended`: to renew, nothing was read.',
  })
  state!: BankSyncState

  @ApiProperty({
    type: ImportDetailDto,
    nullable: true,
    description: 'The pending import, only when there is one to confirm.',
  })
  import!: ImportDetailDto | null
}
