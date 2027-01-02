/**
 * What is open on the titles of an account: one of them, a new one, or the
 * money not invested.
 */
export type PositionPanel =
  | { on: 'title'; isin: string }
  | { on: 'add' }
  | { on: 'cash' }
