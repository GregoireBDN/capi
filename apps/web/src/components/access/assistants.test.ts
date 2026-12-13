import { describe, expect, it } from 'vitest'
import type { AccessTokenDto, OAuthGrantDto } from '#/api/types.gen'
import { assistantOfHost, assistantStates, skillStateOf } from './assistants'

const NOW = new Date('2026-12-13T10:00:00.000Z')

/** Synthetic accesses only. */
const grant = (over: Partial<OAuthGrantDto>): OAuthGrantDto => ({
  id: '40000000-0000-4000-8000-000000000001',
  clientName: 'Claude',
  redirectHost: 'claude.ai',
  scope: 'read',
  createdAt: '2026-11-01T08:00:00.000Z',
  lastUsedAt: '2026-12-13T08:00:00.000Z',
  expiresAt: '2099-01-01T08:00:00.000Z',
  skillVersion: null,
  ...over,
})
const token = (over: Partial<AccessTokenDto>): AccessTokenDto => ({
  id: '30000000-0000-4000-8000-000000000001',
  name: 'Claude sur Mac',
  tokenPrefix: 'fin_pat_AbCd',
  scope: 'write',
  createdAt: '2026-10-01T08:00:00.000Z',
  expiresAt: null,
  lastUsedAt: null,
  expired: false,
  skillVersion: null,
  ...over,
})

const stateOf = (
  id: string,
  tokens: AccessTokenDto[],
  grants: OAuthGrantDto[] | null,
) => assistantStates(tokens, grants, NOW).find((s) => s.assistant.id === id)

describe('assistants (#1054)', () => {
  it('tells the assistant from where its sign-in comes back', () => {
    expect(assistantOfHost('claude.ai')).toBe('claude')
    expect(assistantOfHost('Claude.com')).toBe('claude')
    expect(assistantOfHost('chatgpt.com')).toBe('chatgpt')
    expect(assistantOfHost('oauth-redirect.googleusercontent.com')).toBe(
      'gemini',
    )
    expect(assistantOfHost('googleusercontent.com')).toBeUndefined()
    expect(assistantOfHost('notclaude.ai')).toBeUndefined()
    expect(assistantOfHost('example.test')).toBeUndefined()
  })

  it('says Claude is connected by its connector, with its last use', () => {
    const claude = stateOf('claude', [], [grant({})])
    expect(claude?.connected).toBe(true)
    expect(claude?.lastSeen).toBe('2026-12-13T08:00:00.000Z')
    expect(stateOf('chatgpt', [], [grant({})])?.connected).toBe(false)
  })

  it('counts a Mac key for Claude, never a script key', () => {
    expect(stateOf('claude', [token({})], null)?.connected).toBe(true)
    expect(
      stateOf('claude', [token({ name: 'Mon script' })], null)?.connected,
    ).toBe(false)
  })

  it('counts a Gemini CLI key for Gemini only (#1056)', () => {
    const key = token({ name: 'Gemini CLI' })
    expect(stateOf('gemini', [key], null)?.connected).toBe(true)
    expect(stateOf('claude', [key], null)?.connected).toBe(false)
    expect(stateOf('chatgpt', [key], null)?.connected).toBe(false)
  })

  it('leaves out expired accesses', () => {
    expect(
      stateOf(
        'claude',
        [token({ expired: true })],
        [grant({ expiresAt: '2026-12-01T00:00:00.000Z' })],
      )?.connected,
    ).toBe(false)
  })
})

describe('skillStateOf (#1057)', () => {
  const CAPI = '2026-12-13.1a2b3c4'

  it('says « none » when no Claude access ever reported a Skill', () => {
    expect(
      skillStateOf({ tokens: [token({})], grants: [grant({})] }, CAPI, NOW),
    ).toBe('none')
    // Another assistant's report is not Claude's Skill.
    expect(
      skillStateOf(
        {
          tokens: [token({ name: 'Gemini CLI', skillVersion: CAPI })],
          grants: [grant({ redirectHost: 'chatgpt.com', skillVersion: CAPI })],
        },
        CAPI,
        NOW,
      ),
    ).toBe('none')
  })

  it('says « current » for Capi’s version, « old » for an earlier one', () => {
    expect(
      skillStateOf(
        { tokens: [], grants: [grant({ skillVersion: CAPI })] },
        CAPI,
        NOW,
      ),
    ).toBe('current')
    expect(
      skillStateOf(
        { tokens: [], grants: [grant({ skillVersion: '2026-11-30.0000000' })] },
        CAPI,
        NOW,
      ),
    ).toBe('old')
    // A newer one (a preview's Skill) is not asked to be replaced.
    expect(
      skillStateOf(
        { tokens: [], grants: [grant({ skillVersion: '2026-12-20.fffffff' })] },
        CAPI,
        NOW,
      ),
    ).toBe('current')
  })

  it('reads the most recently used Claude access, live ones only', () => {
    const fresh = grant({
      skillVersion: '2026-11-30.0000000',
      lastUsedAt: '2026-12-13T09:00:00.000Z',
    })
    const stale = token({
      skillVersion: CAPI,
      lastUsedAt: '2026-12-01T09:00:00.000Z',
    })
    expect(skillStateOf({ tokens: [stale], grants: [fresh] }, CAPI, NOW)).toBe(
      'old',
    )
    const gone = grant({
      skillVersion: '2026-11-30.0000000',
      expiresAt: '2026-12-01T00:00:00.000Z',
    })
    expect(skillStateOf({ tokens: [stale], grants: [gone] }, CAPI, NOW)).toBe(
      'current',
    )
  })
})
