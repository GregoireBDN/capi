/** What an access may do: read, also file and write, or only note payments. */
export type AccessScope = 'read' | 'write' | 'capture'

/** A personal access key, as the API lists it. */
export interface AccessKey {
  id: string
  name: string
  scope: AccessScope
  createdAt: string
  expiresAt: string | null
  lastUsedAt: string | null
  expired: boolean
  skillVersion: string | null
}

/** An app connected through its connector, as the API lists it. */
export interface ConnectedApp {
  id: string
  clientName: string
  redirectHost: string
  scope: AccessScope
  createdAt: string
  lastUsedAt: string | null
  expiresAt: string
  skillVersion: string | null
}

/**
 * One row of « Accès actifs » (#329): a personal access token (Claude on a
 * Mac, a script) or an app connected through OAuth (claude.ai, the phone).
 */
export interface AccessItem {
  /** Unique across both kinds. */
  key: string
  kind: 'token' | 'app'
  id: string
  name: string
  scope: AccessScope
  createdAt: string
  lastUsedAt: string | null
  expiresAt: string | null
  expired: boolean
  /** Where a connected app sends its sign-in back (`claude.ai`). */
  host?: string
}

/** Tokens and connected apps in one list, the last used first. */
export function mergeAccesses(
  tokens: readonly AccessKey[],
  grants: readonly ConnectedApp[] | null | undefined,
  now: Date,
): AccessItem[] {
  const items: AccessItem[] = [
    ...tokens.map(
      (token): AccessItem => ({
        key: `token:${token.id}`,
        kind: 'token',
        id: token.id,
        name: token.name,
        scope: token.scope,
        createdAt: token.createdAt,
        lastUsedAt: token.lastUsedAt,
        expiresAt: token.expiresAt,
        expired: token.expired,
      }),
    ),
    ...(grants ?? []).map(
      (grant): AccessItem => ({
        key: `app:${grant.id}`,
        kind: 'app',
        id: grant.id,
        name: grant.clientName,
        scope: grant.scope,
        createdAt: grant.createdAt,
        lastUsedAt: grant.lastUsedAt,
        expiresAt: grant.expiresAt,
        expired: Date.parse(grant.expiresAt) <= now.getTime(),
        host: grant.redirectHost,
      }),
    ),
  ]
  const recency = (item: AccessItem) =>
    Date.parse(item.lastUsedAt ?? item.createdAt)
  // Expired ones last: they no longer work, they are only there to be removed.
  return items.sort(
    (a, b) => Number(a.expired) - Number(b.expired) || recency(b) - recency(a),
  )
}

/**
 * A name for a new token that no active one has: « Claude sur Mac », then
 * « Claude sur Mac 2 »…
 */
export function uniqueName(base: string, taken: readonly string[]): string {
  const names = new Set(taken.map((name) => name.trim().toLowerCase()))
  if (!names.has(base.toLowerCase())) return base
  for (let n = 2; ; n++) {
    const name = `${base} ${n}`
    if (!names.has(name.toLowerCase())) return name
  }
}

/** How long a new key lasts, in days; `null` = no end. */
export const KEY_DURATIONS: readonly { days: number | null; label: string }[] =
  [
    { days: 30, label: '30 jours' },
    { days: 90, label: '90 jours' },
    { days: 365, label: '1 an' },
    { days: null, label: 'Sans limite' },
  ]

/**
 * Where the « Capi » shortcut sends a payment with the capture key (#1018):
 * the phrase said to Siri or the Apple Pay automation's text.
 */
export function captureUrl(apiUrl: string): string {
  return `${apiUrl}/api/capture/phone`
}

/**
 * The one thing pasted when a shortcut is installed (#1821): where it
 * sends, a space, the key it sends with. The shortcut splits them itself.
 */
export function captureCode(apiUrl: string, token: string): string {
  return `${captureUrl(apiUrl)} ${token}`
}
