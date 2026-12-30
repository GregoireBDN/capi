import { describe, expect, it } from 'vitest'
import { assistantSteps } from './assistant-steps'
import { ASSISTANTS } from './assistants'
import type { AssistantId, AssistantState } from './assistants'

const state = (
  id: AssistantId,
  over: Partial<AssistantState> = {},
): AssistantState => ({
  assistant: ASSISTANTS.find((assistant) => assistant.id === id)!,
  connected: false,
  byKey: false,
  byConnector: false,
  lastSeen: null,
  ...over,
})

const ways = (steps: readonly { way: string }[]) => steps.map(({ way }) => way)

describe('assistantSteps (#1788)', () => {
  it('gives Claude its two ways in, then Capi’s methods', () => {
    const steps = assistantSteps(state('claude', { byKey: true }), {
      remoteOn: true,
      skill: 'none',
      device: 'other',
    })
    expect(ways(steps)).toEqual(['mac', 'connector', 'skill'])
    expect(steps.map(({ done }) => done)).toEqual([true, false, false])
  })

  it('offers this device’s way first and says so', () => {
    const steps = assistantSteps(state('claude'), {
      remoteOn: true,
      skill: 'none',
      device: 'phone',
    })
    expect(ways(steps)).toEqual(['connector', 'mac', 'skill'])
    expect(steps[0].name).toBe(
      'Claude sur le téléphone et claude.ai, cet appareil',
    )
  })

  it('keeps the connectors out while remote access is off', () => {
    const options = { remoteOn: false, skill: 'none', device: 'other' } as const
    expect(ways(assistantSteps(state('claude'), options))).toEqual([
      'mac',
      'skill',
    ])
    expect(assistantSteps(state('chatgpt'), options)).toEqual([])
    expect(ways(assistantSteps(state('gemini'), options))).toEqual([
      'gemini-cli',
    ])
  })

  it('marks an old Skill to do again, a current one done', () => {
    const last = (skill: 'old' | 'current') =>
      assistantSteps(state('claude', { byConnector: true }), {
        remoteOn: true,
        skill,
        device: 'other',
      }).at(-1)
    expect(last('old')).toMatchObject({ done: false, stale: true })
    expect(last('current')).toMatchObject({ done: true, stale: false })
  })
})
