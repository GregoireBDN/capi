import type { NotificationSubject } from '#/email'
import {
  NOTIFICATION_KINDS,
  type NotificationFamily,
} from './notification-kinds'

const OF_FAMILY: Record<NotificationFamily, NotificationSubject> = {
  reminders: 'reminder',
  budget: 'budget',
  subscriptions: 'subscription',
  friends: 'bill',
  investments: 'growth',
  security: 'security',
}

/** The friends' kinds that are not about a shared expense. */
const OF_KIND: Readonly<Record<string, NotificationSubject>> = {
  link_requested: 'friends',
  invitation_accepted: 'friends',
  shared_budget_changed: 'shared',
}

/** The blue word over a kind's email; the digest, of several kinds, its own. */
export function notificationSubject(kind: string): NotificationSubject {
  const known = NOTIFICATION_KINDS[kind]
  return OF_KIND[kind] ?? (known ? OF_FAMILY[known.family] : 'digest')
}
