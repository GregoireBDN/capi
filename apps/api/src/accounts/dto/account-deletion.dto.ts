import { ApiProperty } from '@nestjs/swagger'

const count = (description: string) =>
  ApiProperty({ type: 'integer', minimum: 0, description })

/**
 * What deleting an account takes with it (#297), for the confirmation. Budgets
 * and categories are never touched; closed months keep their frozen report.
 */
export class AccountDeletionPreviewDto {
  @count('Transactions of the account, imported or entered by hand.')
  transactions!: number

  @count('Bank imports and crypto exchange imports of the account.')
  imports!: number

  @count('Balance or value snapshots.')
  snapshots!: number

  @count('Crypto holding lines (imported, synced or typed by hand).')
  cryptoHoldings!: number

  @count(
    'Position statements of a PEA or a compte-titres (ADR 0006), each with its lines.',
  )
  positionStatements!: number

  @count('Dividends of a PEA or a compte-titres (#414, #1658).')
  dividends!: number

  @count('Wallet public keys and tokens read for the account.')
  walletKeys!: number

  @count('Recurring items (subscriptions, fixed costs) found on the account.')
  recurringItems!: number

  @count('Categorization rules limited to this account.')
  rules!: number

  @count(
    'Envelope movements on this account (the envelopes stay; their money here goes).',
  )
  envelopeMovements!: number

  @count(
    'Closed months with data of this account: their frozen report keeps its figures.',
  )
  closedMonths!: number
}
