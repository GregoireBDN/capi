import { describe, expect, it } from 'vitest'
import { EARLY_MODULES } from '@capi/shared/modules'
import { closedModules } from './early-modules'

const on = (source: NodeJS.ProcessEnv, email = 'tester@capi.test') =>
  closedModules(email, source)

describe('the early modules (PEA, compte-titres, crypto)', () => {
  it('are closed to everyone in production until someone is named', () => {
    expect(on({ NODE_ENV: 'production' })).toEqual(EARLY_MODULES)
    expect(
      on({ NODE_ENV: 'production', EARLY_MODULES_USER_EMAIL: ' , ' }),
    ).toEqual(EARLY_MODULES)
  })

  it('are open on a local server unless someone is named', () => {
    expect(on({ NODE_ENV: 'development' })).toEqual([])
    expect(on({ EARLY_MODULES_USER_EMAIL: 'owner@capi.test' })).toEqual(
      EARLY_MODULES,
    )
  })

  it('are open to the accounts named, and to them only', () => {
    const source = {
      NODE_ENV: 'production',
      EARLY_MODULES_USER_EMAIL: 'owner@capi.test, Second@capi.test',
    } as const
    expect(on(source, 'Owner@capi.test')).toEqual([])
    expect(on(source, 'second@capi.test')).toEqual([])
    expect(on(source, 'not-owner@capi.test')).toEqual(EARLY_MODULES)
    expect(on({ ...source, EARLY_MODULES_USER_EMAIL: '*' })).toEqual([])
  })
})
