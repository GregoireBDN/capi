import type { bankConnectionsTable } from '#/database/schema'

type Connection = Pick<
  typeof bankConnectionsTable.$inferSelect,
  'state' | 'validUntil'
>

/** `active` is over by itself once its day has passed. */
export function stateOf(
  { state, validUntil }: Connection,
  now: Date,
): Connection['state'] {
  return state === 'active' && validUntil! <= now ? 'ended' : state
}

export const consentIsOver = (connection: Connection, now: Date) =>
  stateOf(connection, now) === 'ended'
