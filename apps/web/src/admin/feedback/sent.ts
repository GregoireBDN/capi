import { daysBetween } from '@capi/shared/usage-reading'
import type { FeedbackDto } from '#/api/types.gen'
import { agoLabel } from '../pages/persons'

const PARIS = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' })

/** « hier », by the days of Europe/Paris. */
export const sentLabel = ({ sentAt }: FeedbackDto, now: Date) =>
  agoLabel(daysBetween(PARIS.format(new Date(sentAt)), PARIS.format(now)))
