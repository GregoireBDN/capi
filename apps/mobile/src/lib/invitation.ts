/**
 * The code of an invitation, from the link of its email pasted whole or from
 * the code alone; null when there is none in it.
 */
export function invitationCode(pasted: string): string | null {
  const text = pasted.trim()
  const inLink = /[#?&]code=([\w-]+)/.exec(text)?.[1]
  return inLink ?? (/^[\w-]+$/.test(text) ? text : null)
}
