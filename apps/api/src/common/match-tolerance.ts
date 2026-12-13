/**
 * Max distance in days between a row typed by hand (an expense noted during
 * the month, #137, or an expected charge, #661) and the bank row that
 * replaces it: a card payment is booked a few days after the purchase, a
 * weekend or a bank holiday adds more.
 */
export const MANUAL_MATCH_TOLERANCE_DAYS = 5
