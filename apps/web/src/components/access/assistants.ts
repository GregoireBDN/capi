import type { AccessTokenDto, OAuthGrantDto } from '#/api/types.gen'

/** The assistants Capi works with (#1052): Claude today, then ChatGPT, Gemini. */
export type AssistantId = 'claude' | 'chatgpt' | 'gemini'

export interface Assistant {
  id: AssistantId
  name: string
  /** Where its connector sends the sign-in back (a grant's `redirectHost`). */
  hosts: readonly string[]
  /** Whether it can connect today; the others say « Bientôt ». */
  available: boolean
  /** A key made for it on a Mac is named after it (« Claude sur Mac »). */
  keyName?: RegExp
}

export const ASSISTANTS: readonly Assistant[] = [
  {
    id: 'claude',
    name: 'Claude',
    hosts: ['claude.ai', 'claude.com'],
    available: true,
    keyName: /\bclaude\b/i,
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    hosts: ['chatgpt.com', 'chat.openai.com'],
    available: true,
  },
  {
    id: 'gemini',
    name: 'Gemini',
    // The Gemini app's connected apps return to Google's OAuth host (#1056).
    hosts: ['oauth-redirect.googleusercontent.com'],
    available: true,
    keyName: /\bgemini\b/i,
  },
]

/** The assistant a connected app's sign-in comes back to, if one of them. */
export function assistantOfHost(host: string): AssistantId | undefined {
  const bare = host.toLowerCase()
  return ASSISTANTS.find((assistant) =>
    assistant.hosts.some(
      (known) => bare === known || bare.endsWith(`.${known}`),
    ),
  )?.id
}

/** What an assistant's card shows: connected or not, and its last use. */
export interface AssistantState {
  assistant: Assistant
  connected: boolean
  /** Connected through a key on a computer (« Claude sur Mac », Gemini CLI). */
  byKey: boolean
  /** Connected through its connector (its site, then its phone app). */
  byConnector: boolean
  /** The latest use of any of its accesses, else when the first was made. */
  lastSeen: string | null
}

const isLive = (expiresAt: string | null, now: Date) =>
  expiresAt === null || Date.parse(expiresAt) > now.getTime()

const latest = (dates: readonly (string | null)[]) =>
  dates
    .filter((date): date is string => date !== null)
    .sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null

/**
 * Each assistant's state (#1054): connected while one of its accesses still
 * works, a connector approved from its site (the grant's host tells which
 * assistant) or a key made for it on a Mac (« Claude sur Mac », « Gemini
 * CLI », #1056).
 */
export function assistantStates(
  tokens: readonly AccessTokenDto[],
  grants: readonly OAuthGrantDto[] | null | undefined,
  now: Date,
): AssistantState[] {
  return ASSISTANTS.map((assistant) => {
    const apps = (grants ?? []).filter(
      (grant) =>
        assistantOfHost(grant.redirectHost) === assistant.id &&
        isLive(grant.expiresAt, now),
    )
    const keys = tokens.filter(
      (token) => !token.expired && !!assistant.keyName?.test(token.name),
    )
    const all = [...apps, ...keys]
    return {
      assistant,
      connected: all.length > 0,
      byKey: keys.length > 0,
      byConnector: apps.length > 0,
      lastSeen: latest(all.map((one) => one.lastUsedAt ?? one.createdAt)),
    }
  })
}

/**
 * The Skill Claude holds (#1057): `current` when the version it last
 * reported is Capi's (or newer, a preview's), `old` when Capi's changed
 * since, `none` when no Claude access ever reported one.
 */
export type SkillState = 'current' | 'old' | 'none'

/** The day part of a Skill version, `2026-12-13`. */
const skillDay = (version: string) => version.slice(0, 10)

/**
 * The Skill state of Claude's live accesses: the version the most recently
 * used one reported, compared with Capi's own (`SKILL_VERSION`).
 */
export function skillStateOf(
  accesses: {
    tokens: readonly AccessTokenDto[]
    grants: readonly OAuthGrantDto[] | null | undefined
  },
  capi: string,
  now: Date,
): SkillState {
  const { tokens, grants } = accesses
  const claude = ASSISTANTS[0]
  const reports = [
    ...(grants ?? []).filter(
      (grant) =>
        assistantOfHost(grant.redirectHost) === 'claude' &&
        isLive(grant.expiresAt, now),
    ),
    ...tokens.filter(
      (token) => !token.expired && !!claude.keyName?.test(token.name),
    ),
  ]
    .filter((access) => access.skillVersion != null)
    .sort(
      (a, b) =>
        Date.parse(b.lastUsedAt ?? b.createdAt) -
        Date.parse(a.lastUsedAt ?? a.createdAt),
    )
  const held = reports[0]?.skillVersion
  if (!held) return 'none'
  if (held === capi || skillDay(held) > skillDay(capi)) return 'current'
  return 'old'
}
