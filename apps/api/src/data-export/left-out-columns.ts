/**
 * Columns left out: `user_id` (the same on every row) and a wallet's public key,
 * which reveals its whole history (the owner keeps it in their wallet app).
 */
export const LEFT_OUT_COLUMNS: Record<string, readonly string[]> = {
  crypto_wallet_keys: ['public_key', 'public_key_hash'],
  // A keyed hash of the contact's name (#746), nothing readable.
  contacts: ['name_index'],
  // The same of a word taught to the assistant (#1712): the word is there.
  assistant_words: ['word_index'],
  // The merchant's keyed hash and the names' copies for the jobs (#839,
  // #1027): names and merchants are exported in clear.
  recurring_items: [
    'merchant_key_index',
    'expected_raw_label',
    'expected_merchant',
  ],
  contact_charges: ['expected_raw_label', 'expected_merchant'],
  // The provider's references (#1312): secrets that read the bank account.
  bank_connections: ['consent_ref', 'request_hash'],
  bank_connection_accounts: ['account_ref', 'stable_ref'],
  // The vault's titles and keys are encrypted (#789): the PDFs themselves
  // come in `documents/`, named by their title, when the vault is open.
  documents: ['title', 'file_key', 'content_hash'],
}
