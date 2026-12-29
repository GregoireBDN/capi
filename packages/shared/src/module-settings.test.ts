import { expect, it } from 'vitest'
import {
  childrenOn,
  MODULE_GLYPHS,
  moduleChildren,
  moduleParent,
  moduleSection,
  moduleTone,
  statesOfModules,
} from './module-settings'
import { PHOSPHOR } from './phosphor.gen'
import { MODULE_GROUPS, MODULE_IDS } from './modules'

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

it('has an icon for every module', () => {
  for (const id of MODULE_IDS) expect(PHOSPHOR[MODULE_GLYPHS[id]]).toBeTruthy()
})

it('gives a child its parent’s colour, two sections never the same', () => {
  expect(moduleTone('pea')).toBe(moduleTone('investments'))
  const tones = MODULE_GROUPS.map(({ modules }) => moduleTone(modules[0]))
  expect(new Set(tones).size).toBe(MODULE_GROUPS.length)
})

it('counts what is on in a module', () => {
  const states = statesOfModules(
    MODULE_IDS.map((id) => ({ id, enabled: id !== 'crypto' })),
  )
  expect(childrenOn('investments', states)).toBe('3 sur 4')
})
