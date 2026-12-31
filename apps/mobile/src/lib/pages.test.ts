import { describe, expect, it } from 'vitest'
import { isSettingsPage, menuRows, moduleOff, pageOf } from './pages'
import type { IsOn } from './pages'

const all: IsOn = () => true
const without =
  (...off: string[]): IsOn =>
  (id) =>
    !off.includes(id)
const paths = (isOn: IsOn) => menuRows(isOn).map(({ path }) => path)

describe('pageOf', () => {
  it('finds the page of a sub-page', () => {
    expect(pageOf('/owed/12')).toBe('/owed')
    expect(pageOf('/settings/modules')).toBe('/settings')
  })
  it('does not take a longer name for a sub-page', () => {
    expect(pageOf('/budgets')).toBeUndefined()
  })
})

describe('isSettingsPage', () => {
  it('holds Réglages and the pages it opens', () => {
    expect(isSettingsPage('/settings')).toBe(true)
    expect(isSettingsPage('/settings/security')).toBe(true)
    expect(isSettingsPage('/rules/overlaps')).toBe(true)
    expect(isSettingsPage('/menu')).toBe(false)
    expect(isSettingsPage('/budget')).toBe(false)
  })
})

describe('the menu', () => {
  it('loses the pages of a module switched off', () => {
    expect(paths(all)).toContain('/salary')
    expect(paths(without('salary'))).not.toContain('/salary')
    expect(moduleOff('/owed/12', without('shared-expenses'))).toBe(
      'shared-expenses',
    )
  })
  it('opens the year when the month close is off', () => {
    const rows = menuRows(without('month-close'))
    expect(rows.find(({ label }) => label === 'Bilans')?.path).toBe(
      '/year-review',
    )
    const neither = menuRows(without('month-close', 'year-review'))
    expect(neither.some(({ label }) => label === 'Bilans')).toBe(false)
  })
})
