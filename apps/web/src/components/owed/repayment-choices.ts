import type { ReceivableDto, RepaymentOptionsDto } from '#/api/types.gen'

/** What the cards read of what a transfer can repay. */
export type RepaymentChoices = Pick<
  RepaymentOptionsDto,
  | 'direction'
  | 'splitId'
  | 'availableCents'
  | 'contacts'
  | 'contactId'
  | 'suggestion'
  | 'expected'
  | 'advances'
> & {
  items: Pick<
    ReceivableDto,
    'id' | 'label' | 'bookingDate' | 'leftCents' | 'category'
  >[]
}
