import { describe, expect, it } from 'vitest'
import { offlineLoader } from './offline-loader'

describe('offlineLoader', () => {
  const entry = {
    type: 'chunk' as const,
    fileName: 'assets/index-a1.js',
    isEntry: true,
  }

  it('loads the style sheets, then the client entry', () => {
    const source = offlineLoader([
      { type: 'chunk', fileName: 'assets/other-b2.js' },
      { type: 'asset', fileName: 'assets/globals-c3.css' },
      entry,
    ])
    expect(source).toContain('["/assets/globals-c3.css"]')
    expect(source).toContain('await import("/assets/index-a1.js")')
    expect(source).not.toContain('other-b2')
  })

  it('fails the build when the entry is not the one expected', () => {
    expect(() => offlineLoader([])).toThrow('one client entry')
    expect(() => offlineLoader([entry, entry])).toThrow('one client entry')
  })
})
