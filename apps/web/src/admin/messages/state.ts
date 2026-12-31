import { announcementState } from '@capi/shared/announcements'
import { daysBetween } from '@capi/shared/days'
import type { AdminAnnouncementDto } from '#/api/types.gen'
import { dayAndMonth } from '../charts/days'
import { audienceName } from './draft'

const PARIS = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' })

/** « encore 5 jours », « le 15 janvier », « jusqu’au 3 décembre ». */
function whenOf(message: AdminAnnouncementDto, today: string): string {
  const state = announcementState(message, today)
  if (state === 'planned') return `le ${dayAndMonth(message.startsOn)}`
  if (state === 'over')
    return message.stoppedAt
      ? `arrêté le ${dayAndMonth(PARIS.format(new Date(message.stoppedAt)))}`
      : `fini le ${dayAndMonth(message.endsOn)}`
  const left = daysBetween(today, message.endsOn)
  if (left === 0) return 'dernier jour'
  return `encore ${left}\u00a0jour${left > 1 ? 's' : ''}`
}

/** « Tout le monde · encore 5 jours »: who and until when, under its name. */
export const aboutOf = (message: AdminAnnouncementDto, today: string) =>
  `${audienceName(message.audience, message.people)} · ${whenOf(message, today)}`
