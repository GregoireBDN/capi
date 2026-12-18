import { ApiProperty } from '@nestjs/swagger'

/** Whether an account's balance is an estimated month end (#939). */
export class AccountEstimateDto {
  @ApiProperty({
    type: Boolean,
    required: false,
    description:
      'True when the balance is an estimated month end (#939: no statement came, grown from the last known value); absent otherwise.',
  })
  balanceEstimated?: boolean
}
