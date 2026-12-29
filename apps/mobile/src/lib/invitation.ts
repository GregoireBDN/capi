/**
 * The code of an invitation, from the link of its email pasted whole or from
 * the code alone; null when there is none in it.
 */
export function invitationCode(pasted: string): string | null {
  const text = pasted.trim()
  const inLink = /[#?&]code=([\w-]+)/.exec(text)?.[1]
  return inLink ?? (/^[\w-]+$/.test(text) ? text : null)
}

/**
 * The app's own page for an invitation's address, tapped in the email and
 * handed over by the iPhone (Associated Domains, `app.config.ts`); null for
 * any other address. The code leaves the fragment, which the router drops.
 */
export function invitationPage(address: string): string | null {
  if (!/^https:\/\/[^/]+\/inscription\/?[#?]/.test(address)) return null
  const code = invitationCode(address)
  return code && `/inscription?code=${code}`
}
