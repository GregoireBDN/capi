/** Which server this is, told by its address; null for the real data. */
export interface ServerMark {
  label: string
  color: string
}

const STAGING = '#047857'
const LOCAL = '#7c3aed'

export function serverMark(origin: string): ServerMark | null {
  const host = /^https?:\/\/([^/:]+)/.exec(origin)?.[1] ?? ''
  const preview = /^capi-pr-(\d+)\./.exec(host)
  if (preview) return { label: `Aperçu ${preview[1]}`, color: STAGING }
  if (host.startsWith('capi-staging.'))
    return { label: 'Staging', color: STAGING }
  if (host.startsWith('capi.')) return null
  return { label: 'Local', color: LOCAL }
}
