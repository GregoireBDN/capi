import type { NotificationMessage } from './notification-kinds'

/**
 * What a notification's text may never show (#721, `docs/domain/privacy.md`):
 * a euro sign, a figure with cents (`312,40`, `12.50`) or a run of five
 * digits (an account or card number). The same pattern is the database's
 * check on `notification_queue` (POSIX regex, read by Postgres and by JS).
 */
export const NOTIFICATION_TEXT_UNSAFE = '€|[0-9][.,][0-9]{2}|[0-9]{5}'

const unsafe = new RegExp(NOTIFICATION_TEXT_UNSAFE)

/** Whether `text` can be shown on a locked screen. */
export function isSafeNotificationText(text: string): boolean {
  return !unsafe.test(text)
}

/** Whether `url` is a path of the app (never another site). */
export function isAppPath(url: string): boolean {
  return /^\/([^/\\]|$)/.test(url) && url.length <= 200
}

/** Refuses a text a locked screen must never show (a programming error). */
export function assertSafeMessage(message: NotificationMessage): void {
  const texts = [message.title, message.body ?? '']
  if (!texts.every(isSafeNotificationText)) {
    throw new Error('A notification never shows an amount or a number')
  }
  if (!isAppPath(message.url)) {
    throw new Error('A notification opens a page of the app')
  }
}

/** A shared expense as a notification names it: its title and day. */
export interface ClaimText {
  /** Empty when a job cannot read it (#750). */
  title: string
  bookedOn: string
}

const MAX_LINES = 3
const MAX_LINE = 44
/** The queue holds 160 characters: room is kept for « et N autres ». */
const MAX_BODY = 160 - 14
const SHORT_DATE = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})

/**
 * The expenses as lines « Restaurant · 19 nov. », at most three and « et N
 * autres ». A title that looks like an amount or a number is left out: its
 * day stays, so that the count is right. `notification-email.ts` reads them
 * back to say them in a sentence.
 */
export function claimLines(claims: readonly ClaimText[]): string | undefined {
  const lines = claims.map(({ title, bookedOn }) => {
    const day = SHORT_DATE.format(new Date(`${bookedOn}T00:00:00Z`))
    const text = title.trim().replace(/\s+/g, ' ')
    if (text === '' || !isSafeNotificationText(text)) return day
    const short =
      text.length > MAX_LINE ? `${text.slice(0, MAX_LINE - 1)}…` : text
    return `${short} · ${day}`
  })
  const shown: string[] = []
  for (const line of lines) {
    const next = [...shown, line].join('\n')
    if (shown.length === MAX_LINES || next.length > MAX_BODY) break
    shown.push(line)
  }
  const more = lines.length - shown.length
  if (more > 0) shown.push(more === 1 ? 'et 1 autre' : `et ${more} autres`)
  return shown.length > 0 ? shown.join('\n') : undefined
}
