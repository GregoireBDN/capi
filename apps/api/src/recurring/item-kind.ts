/**
 * What a subscription is (#1226), the owner's: Abonnements groups its
 * subscriptions by it. A short fixed list, checked by the database
 * (`recurring_items_subscription_kind_known`). Null is automatic: the web
 * app guesses it from a well-known name, else « Autre ».
 */
export const SUBSCRIPTION_KINDS = [
  'entertainment',
  'music',
  'productivity',
  'cloud',
  'sport',
  'press',
  'other',
] as const

export type SubscriptionKind = (typeof SUBSCRIPTION_KINDS)[number]
