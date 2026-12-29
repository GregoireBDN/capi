// Amounts typed or read from a statement, as integer cents: the public
// surface of `amounts/`.
export {
  type AmountKey,
  amountKeyOf,
  expenseAmountError,
  pressAmountKey,
  typedAmount,
  typedCents,
} from './amounts/entry'
export { parseEurosToCents, targetError } from './amounts/euros'
export {
  FIGURE_UNIT,
  figureSize,
  figureWidth,
  groupedAmount,
  typedFigure,
} from './amounts/figure'
export {
  type AmountSign,
  LARGE_AMOUNT_CENTS,
  readAmountInput,
  signedCents,
  splitSignedCents,
} from './amounts/signed'
export { centsToInput, parseAmountToCents } from './amounts/statement'
