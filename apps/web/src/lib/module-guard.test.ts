import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ModuleStateDto } from '#/api/types.gen'
import {
  CURRENT_USER_CACHE_MS,
  forgetCurrentUser,
  onGuardStale,
} from './current-user'
import {
  forgetModules,
  isPageAllowed,
  loadModules,
  rememberModules,
} from './module-guard'

const modules = [
  { id: 'envelopes', enabled: false },
  { id: 'subscriptions', enabled: true },
] as const

describe('isPageAllowed (#980)', () => {
  it('keeps a switched-off module’s pages and sub-pages closed', () => {
    expect(isPageAllowed('/envelopes/abc', [...modules])).toBe(false)
    expect(isPageAllowed('/subscriptions', [...modules])).toBe(true)
  })

  it('closes a shared budget’s page with its module (#1267)', () => {
    const off = [{ id: 'shared-budget', enabled: false }] as const
    expect(isPageAllowed('/shared-budgets/abc', [...off])).toBe(false)
    expect(isPageAllowed('/budget', [...off])).toBe(true)
  })

  it('opens the core’s pages, and any page when the API could not say', () => {
    expect(isPageAllowed('/budget', [...modules])).toBe(true)
    expect(isPageAllowed('/envelopes-x', [...modules])).toBe(true)
    expect(isPageAllowed('/envelopes/abc', null)).toBe(true)
  })
})

describe('loadModules (a change of page never waits)', () => {
  const known = [{ id: 'envelopes', enabled: true }] as ModuleStateDto[]
  const switched = [{ id: 'envelopes', enabled: false }] as ModuleStateDto[]

  afterEach(() => {
    forgetModules()
  })

  it('asks once, then answers from memory', async () => {
    const list = vi.fn().mockResolvedValue(known)
    await expect(loadModules(list, () => 0)).resolves.toBe(known)
    await expect(loadModules(list, () => 1)).resolves.toBe(known)
    expect(list).toHaveBeenCalledTimes(1)
  })

  it('does not wait for an API that never answers', async () => {
    rememberModules(known, () => 0)
    const list = vi.fn(() => new Promise<null>(() => undefined))
    await expect(
      loadModules(list, () => CURRENT_USER_CACHE_MS),
    ).resolves.toBe(known)
    expect(list).toHaveBeenCalledTimes(1)
  })

  it('runs the guards again when a module was switched elsewhere', async () => {
    rememberModules(known, () => 0)
    const stale = vi.fn()
    const stop = onGuardStale(stale)
    const list = vi.fn().mockResolvedValue(switched)

    await loadModules(list, () => CURRENT_USER_CACHE_MS)
    await vi.waitFor(() => {
      expect(stale).toHaveBeenCalledTimes(1)
    })
    await expect(
      loadModules(list, () => CURRENT_USER_CACHE_MS),
    ).resolves.toBe(switched)
    stop()
  })

  it('keeps what it knows when the API cannot say', async () => {
    rememberModules(known, () => 0)
    const list = vi.fn().mockResolvedValue(null)
    await loadModules(list, () => CURRENT_USER_CACHE_MS)
    await Promise.resolve()
    await expect(
      loadModules(list, () => CURRENT_USER_CACHE_MS + 1),
    ).resolves.toBe(known)
  })

  it('forgets them with the user (another one may sign in)', async () => {
    rememberModules(known)
    forgetCurrentUser()
    const list = vi.fn().mockResolvedValue(switched)
    await expect(loadModules(list)).resolves.toBe(switched)
  })
})
