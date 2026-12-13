import { describe, expect, it } from 'vitest'
import {
  assistantOfCallbacks,
  canonicalResource,
  DEFAULT_REMOTE_MCP_REDIRECT_URIS,
  resolveRemoteMcp,
} from './remote-mcp.config'

const base = {
  APP_URL: 'https://capi.tailnet.example',
  REMOTE_MCP_ENABLED: false,
  isProduction: false,
}

describe('assistantOfCallbacks (#1055)', () => {
  it.each([
    [['https://claude.ai/api/mcp/auth_callback'], 'Claude'],
    [
      [
        'https://claude.ai/api/mcp/auth_callback',
        'https://claude.com/api/mcp/auth_callback',
      ],
      'Claude',
    ],
    [['https://chatgpt.com/connector_platform_oauth_redirect'], 'ChatGPT'],
    [
      [
        'https://chatgpt.com/connector_platform_oauth_redirect',
        'https://claude.ai/api/mcp/auth_callback',
      ],
      undefined,
    ],
    [['http://localhost:6274/callback'], undefined],
    [
      [
        'https://chatgpt.com/connector_platform_oauth_redirect',
        'http://localhost:6274/callback',
      ],
      undefined,
    ],
  ])('%j → %s', (uris, name) => {
    expect(assistantOfCallbacks(uris)).toBe(name)
  })
})

describe('resolveRemoteMcp', () => {
  it("allows Claude's and ChatGPT's callbacks by default (#1055)", () => {
    expect(DEFAULT_REMOTE_MCP_REDIRECT_URIS).toEqual([
      'https://claude.ai/api/mcp/auth_callback',
      'https://claude.com/api/mcp/auth_callback',
      'https://chatgpt.com/connector_platform_oauth_redirect',
    ])
  })

  it("is off by default, with the dev adapter and the assistants' callbacks", () => {
    expect(resolveRemoteMcp(base)).toEqual({
      enabled: false,
      issuer: 'http://localhost:4100',
      resource: 'http://localhost:4100/mcp',
      authorizationEndpoint: 'https://capi.tailnet.example/oauth/authorize',
      redirectUris: [...DEFAULT_REMOTE_MCP_REDIRECT_URIS],
    })
  })

  it('derives the issuer and the resource from the public origin', () => {
    const config = resolveRemoteMcp({
      ...base,
      REMOTE_MCP_ENABLED: true,
      isProduction: true,
      REMOTE_MCP_PUBLIC_URL: 'https://capi-mcp.example.com',
    })
    expect(config.issuer).toBe('https://capi-mcp.example.com')
    expect(config.resource).toBe('https://capi-mcp.example.com/mcp')
  })

  it.each([
    [{ REMOTE_MCP_ENABLED: true, isProduction: true }, /required/],
    [
      {
        REMOTE_MCP_ENABLED: true,
        isProduction: true,
        REMOTE_MCP_PUBLIC_URL: 'http://capi-mcp.example.com',
      },
      /https/,
    ],
    [{ REMOTE_MCP_PUBLIC_URL: 'https://mcp.example.com/mcp' }, /plain origin/],
    [{ REMOTE_MCP_REDIRECT_URIS: 'http://evil.example/cb' }, /https/],
    [{ REMOTE_MCP_REDIRECT_URIS: 'not a url' }, /not a URL/],
  ])('refuses %o', (values, message) => {
    expect(() => resolveRemoteMcp({ ...base, ...values })).toThrow(message)
  })

  it('accepts a custom redirect list, loopback included', () => {
    expect(
      resolveRemoteMcp({
        ...base,
        REMOTE_MCP_REDIRECT_URIS:
          'https://claude.ai/api/mcp/auth_callback, http://localhost:6274/callback',
      }).redirectUris,
    ).toEqual([
      'https://claude.ai/api/mcp/auth_callback',
      'http://localhost:6274/callback',
    ])
  })
})

describe('canonicalResource', () => {
  it.each([
    ['https://MCP.Example.com/mcp', 'https://mcp.example.com/mcp'],
    ['https://mcp.example.com/mcp/', 'https://mcp.example.com/mcp'],
    ['https://mcp.example.com/mcp#x', null],
    ['https://mcp.example.com/mcp?x=1', null],
    ['mcp.example.com', null],
  ])('%s → %s', (input, expected) => {
    expect(canonicalResource(input)).toBe(expected)
  })
})
