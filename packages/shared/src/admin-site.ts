/**
 * The API's refusal of the admin account anywhere but on its own site (#568,
 * #1764), told only after the right credentials.
 */
const ADMIN_ELSEWHERE_API_MESSAGE = 'Admin account signs in on the tailnet only'

/** What the sign-in screens say then (« Capi Admin » stays on one line). */
export const ADMIN_ELSEWHERE_LABEL = 'Ce compte s’ouvre dans Capi\u00a0Admin'

export interface AdminElsewhere {
  /** The admin site, when the server has one. */
  link: string | null
}

/** The admin site an API error sends its account to; null for any other error. */
export function adminElsewhere(error: unknown): AdminElsewhere | null {
  if (typeof error !== 'object' || error === null) return null
  const { message, link } = error as { message?: unknown; link?: unknown }
  const said = Array.isArray(message) ? message : [message]
  if (!said.includes(ADMIN_ELSEWHERE_API_MESSAGE)) return null
  const web = typeof link === 'string' && /^https?:\/\//.test(link)
  return { link: web ? link : null }
}
