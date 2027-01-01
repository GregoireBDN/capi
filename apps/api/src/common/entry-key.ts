/**
 * The key an app gives an entry it may send twice: one key adds one row.
 * Same characters as the database rule `transactions_capture_key_form`.
 */
export const ENTRY_KEY_PATTERN = /^[A-Za-z0-9_.:-]{8,100}$/
