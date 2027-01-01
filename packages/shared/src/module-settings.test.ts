import { expect, it } from 'vitest'
import {
  childrenOn,
  isAccountTypeClosed,
  isModuleClosed,
  MODULE_GLYPHS,
  moduleChildren,
  moduleParent,
  moduleSection,
  modulePage,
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

it('tells a module closed to the account from one switched off', () => {
  const listed = [
    { id: 'pea', closed: true },
    { id: 'life-insurance', enabled: false },
  ]
  expect(isModuleClosed(listed, 'pea')).toBe(true)
  expect(isModuleClosed(listed, 'life-insurance')).toBe(false)
  expect(isModuleClosed(undefined, 'pea')).toBe(false)
  expect(isAccountTypeClosed(listed, 'brokerage')).toBe(true)
  expect(isAccountTypeClosed(listed, 'checking')).toBe(false)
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
  expect(childrenOn('investments', states)).toBe('3 activés')
  expect(childrenOn('investments', { ...states, investments: false })).toBe(
    'Non',
  )
  expect(
    childrenOn('shared-expenses', {
      ...states,
      fuel: false,
    }),
  ).toBe('Oui')
})

it('knows the page a module’s switch is on', () => {
  expect(modulePage('crypto')).toBe('investments')
  expect(modulePage('investments')).toBe('investments')
  expect(modulePage('envelopes')).toBeUndefined()
})
