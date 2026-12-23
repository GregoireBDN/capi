import type { AdminUserDto } from '#/api/types.gen'
import { DAY_MS } from '@capi/shared/durations'

const parisDay = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' })
const shortDate = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'Europe/Paris',
})
const time = new Intl.DateTimeFormat('fr-FR', {
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'Europe/Paris',
})

/** Days between two instants, as calendar days in Europe/Paris. */
function daysAgo(iso: string, now: Date): number {
  const day = (d: Date) => Date.parse(parisDay.format(d))
  return Math.round((day(now) - day(new Date(iso))) / DAY_MS)
}

/** « aujourd’hui », « hier », « il y a 3 j », « 12 nov. ». */
export function shortAge(iso: string, now: Date): string {
  const days = daysAgo(iso, now)
  if (days <= 0) return 'aujourd’hui'
  if (days === 1) return 'hier'
  if (days < 7) return `il y a\u00a0${days}\u00a0j`
  return shortDate.format(new Date(iso))
}

/** « aujourd’hui, 21 h 40 », « hier, 9 h 05 », « 12 nov. ». */
export function signInLabel(iso: string | null, now: Date): string {
  if (!iso) return 'Jamais connecté'
  const days = daysAgo(iso, now)
  const at = time.format(new Date(iso)).replace(':', '\u00a0h\u00a0')
  if (days <= 0) return `Connecté aujourd’hui, ${at}`
  if (days === 1) return `Connecté hier, ${at}`
  return `Connecté le ${shortDate.format(new Date(iso))}`
}

/** « 12 nov. » */
export const shortDay = (iso: string) => shortDate.format(new Date(iso))

/** « 1 compte », « 3 comptes ». */
export const accountsLabel = (n: number) =>
  `${n}\u00a0compte${n > 1 ? 's' : ''}`

/** The avatar's colour: one of the chart colours, the same for a user. */
export function avatarColor(user: Pick<AdminUserDto, 'id' | 'state'>): string {
  if (user.state === 'invited') return 'var(--muted-foreground)'
  let hash = 0
  for (const char of user.id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return `var(--chart-${(hash % 8) + 1})`
}
