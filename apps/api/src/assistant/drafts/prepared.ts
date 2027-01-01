import type { AssistantPreparedDto } from '../dto/draft.dto'

/** What can be saved, with nothing where nothing applies. */
export const prepared = (
  said: Pick<AssistantPreparedDto, 'kind' | 'name'> &
    Partial<AssistantPreparedDto>,
): AssistantPreparedDto => ({
  icon: null,
  color: null,
  categoryId: null,
  categoryIds: [],
  envelopeId: null,
  accountId: null,
  accountName: null,
  amountCents: null,
  monthlyCents: null,
  beforeCents: null,
  dueDate: null,
  from: null,
  date: null,
  label: null,
  isMoneyIn: false,
  shares: [],
  isUsualShare: false,
  transactionId: null,
  items: [],
  ...said,
})
