import { describe, expect, it } from 'vitest'
import { parseAppEnvironment } from './app-environment'

describe('parseAppEnvironment (#454, #581)', () => {
  it('takes the web service’s APP_ENVIRONMENT when it names one', () => {
    for (const nodeEnv of ['production', 'development', undefined]) {
      expect(parseAppEnvironment('staging', nodeEnv)).toBe('staging')
      expect(parseAppEnvironment(' Staging ', nodeEnv)).toBe('staging')
      expect(parseAppEnvironment('local', nodeEnv)).toBe('local')
      expect(parseAppEnvironment('PRODUCTION', nodeEnv)).toBe('production')
    }
  })

  it('is production when unset or unknown in a production build, so production needs nothing', () => {
    for (const value of [undefined, null, '', 'stage']) {
      expect(parseAppEnvironment(value, 'production')).toBe('production')
    }
    // The default `nodeEnv`: the client, which reads what the server rendered.
    expect(parseAppEnvironment(undefined)).toBe('production')
  })

  it('is local when unset or unknown outside a production build (pnpm dev)', () => {
    for (const value of [undefined, null, '', 'stage']) {
      expect(parseAppEnvironment(value, 'development')).toBe('local')
      expect(parseAppEnvironment(value, 'test')).toBe('local')
    }
  })
})
