import { describe, expect, it } from 'vitest'
import { appPath } from './notification-tap'

describe('appPath', () => {
  it('opens a page of the app, never another site', () => {
    expect(appPath('/review')).toBe('/review')
    expect(appPath('/')).toBe('/')
    expect(appPath('/owed/12?month=2026-11')).toBe('/owed/12?month=2026-11')
    expect(appPath('//exemple.test')).toBe('/dashboard')
    expect(appPath('/\\exemple.test')).toBe('/dashboard')
    expect(appPath('https://exemple.test')).toBe('/dashboard')
    expect(appPath('capi://settings')).toBe('/dashboard')
    expect(appPath(undefined)).toBe('/dashboard')
    expect(appPath({ url: '/review' })).toBe('/dashboard')
  })
})
