import { expect, it } from 'vitest'
import {
  moduleChildren,
  moduleParent,
  moduleSection,
  statesOfModules,
} from './module-settings'
import { MODULE_PICTURES } from './module-pictures'
import { MODULE_IDS } from './modules'

it('nests a module under the first one it depends on', () => {
  expect(moduleParent('pea')).toBe('investments')
  expect(moduleChildren('investments')).toContain('pea')
  expect(moduleParent('investments')).toBeUndefined()
})

it('puts a child in its parent’s section', () => {
  expect(moduleSection('pea')).toBe(moduleSection('investments'))
  expect(moduleSection('investments')).toBeGreaterThanOrEqual(0)
})

it('answers every module, a missing one at its default', () => {
  const states = statesOfModules([{ id: 'crypto', enabled: false }])
  expect(states.crypto).toBe(false)
  expect(Object.keys(states)).toHaveLength(MODULE_IDS.length)
})

it('has a picture for every module', () => {
  for (const id of MODULE_IDS)
    expect(MODULE_PICTURES[id].length).toBeGreaterThan(0)
})
