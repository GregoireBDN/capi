import { existsSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { PANELS } from './panels'

const names = PANELS.map((panel) => panel.name)

describe('PANELS', () => {
  it('is in alphabetical order, each panel once', () => {
    // Plain character order, the one an editor's « sort lines » gives.
    const sorted = [...new Set(names)].sort((a, b) => (a < b ? -1 : 1))
    expect(names).toEqual(sorted)
  })

  it('names a page of src/app', () => {
    const app = path.resolve(import.meta.dirname, '../app')
    const missing = names.filter(
      (name) => !existsSync(path.join(app, `${name}.tsx`)),
    )
    expect(missing).toEqual([])
  })

  it('keeps a height between a sliver and the whole screen', () => {
    for (const { height } of PANELS) {
      if (height === undefined) continue
      expect(height).toBeGreaterThan(0)
      expect(height).toBeLessThan(1)
    }
  })
})
