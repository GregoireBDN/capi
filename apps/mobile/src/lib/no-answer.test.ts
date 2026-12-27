import { describe, expect, it } from 'vitest'
import { NO_ANSWER_NOTES, noAnswerOf } from './no-answer'

describe('why Capi got no answer (#1350)', () => {
  it('is the phone’s network when the phone says it has none', () => {
    expect(noAnswerOf({ isConnected: false })).toBe('offline')
    expect(noAnswerOf({ isConnected: true, isInternetReachable: false })).toBe(
      'offline',
    )
  })

  it('is the server when the phone has a network, or cannot say', () => {
    expect(noAnswerOf({ isConnected: true, isInternetReachable: true })).toBe(
      'server',
    )
    expect(noAnswerOf({})).toBe('server')
  })

  it('never blames Tailscale on a phone without a network', () => {
    expect(NO_ANSWER_NOTES.offline).not.toContain('Tailscale')
  })
})
