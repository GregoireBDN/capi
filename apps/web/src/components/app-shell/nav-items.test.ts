import { describe, expect, it } from 'vitest'
import {
  MENU_ITEMS,
  NAV_ITEMS,
  PHONE_TABS,
  carriedMonth,
  currentPhoneTab,
  isNavEntryActive,
} from './nav-items'

describe('carriedMonth', () => {
  it('carries the month between month pages', () => {
    expect(carriedMonth('/spending', { month: '2026-09' }, '/budget')).toBe(
      '2026-09',
    )
    expect(
      carriedMonth('/month-review', { month: '2026-09' }, '/transactions'),
    ).toBe('2026-09')
    // Réserves has no month (#996).
    expect(
      carriedMonth('/budget', { month: '2026-09' }, '/reserves'),
    ).toBeUndefined()
  })

  it('carries nothing else', () => {
    // No month chosen, or the whole history.
    expect(carriedMonth('/spending', {}, '/budget')).toBeUndefined()
    expect(
      carriedMonth('/transactions', { month: 'all' }, '/budget'),
    ).toBeUndefined()
    // Not a month page, on either side.
    expect(
      carriedMonth('/spending', { month: '2026-09' }, '/crypto'),
    ).toBeUndefined()
    expect(
      carriedMonth('/dashboard', { month: '2026-09' }, '/spending'),
    ).toBeUndefined()
    // The page itself: its link resets it.
    expect(
      carriedMonth('/spending', { month: '2026-09' }, '/spending'),
    ).toBeUndefined()
  })
})

describe('isNavEntryActive', () => {
  const spending = NAV_ITEMS.find((item) => item.label === 'Mouvements')!

  it('makes « Mouvements » the entry of Opérations, its sub-page (#393)', () => {
    expect(isNavEntryActive('/spending', spending)).toBe(true)
    expect(isNavEntryActive('/transactions', spending)).toBe(true)
    expect(isNavEntryActive('/transactions/42', spending)).toBe(true)
    expect(isNavEntryActive('/transactionsx', spending)).toBe(false)
    expect(isNavEntryActive('/budget', spending)).toBe(false)
  })

  it('leaves Opérations out of the sidebar, its count on « Mouvements »', () => {
    expect(NAV_ITEMS.map((item) => item.to)).not.toContain('/transactions')
    expect(spending.badge).toBe('reviewCount')
  })
})

describe('the phone’s tab bar and Menu (#709)', () => {
  it('puts every page of the sidebar in a tab or a Menu tile, once', () => {
    const reachable = [...PHONE_TABS, ...MENU_ITEMS].map((item) => item.to)
    expect(reachable.sort()).toEqual(NAV_ITEMS.map((item) => item.to).sort())
    expect(PHONE_TABS.map((item) => item.tab?.label)).toEqual([
      'Accueil',
      'Mouvements',
      'Budget',
    ])
    // Every tile has its hue.
    expect(MENU_ITEMS.every((item) => item.tone !== undefined)).toBe(true)
  })

  it('makes the right place current', () => {
    expect(currentPhoneTab('/dashboard')).toBe('/dashboard')
    expect(currentPhoneTab('/forecast')).toBe('/dashboard')
    expect(currentPhoneTab('/net-worth')).toBe('/dashboard')
    expect(currentPhoneTab('/transactions')).toBe('/spending')
    expect(currentPhoneTab('/budget')).toBe('/budget')
    // Abonnements is a Menu tile, out of Budget (#942).
    expect(currentPhoneTab('/subscriptions')).toBe('/menu')
    // Everything else is reached from Menu.
    expect(currentPhoneTab('/menu')).toBe('/menu')
    expect(currentPhoneTab('/accounts/abc')).toBe('/menu')
    expect(currentPhoneTab('/settings/security')).toBe('/menu')
  })
})
