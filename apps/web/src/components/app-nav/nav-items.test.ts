import { describe, expect, it } from 'vitest'
import {
  MENU_ITEMS,
  NAV_GROUPS,
  NAV_ITEMS,
  PHONE_TABS,
  carriedMonth,
  currentPhoneTab,
  isNavEntryActive,
  shownNavGroups,
  sidebarEntries,
} from './nav-items'

describe('carriedMonth', () => {
  it('carries the month between month pages', () => {
    expect(carriedMonth('/transactions', { month: '2026-09' }, '/budget')).toBe(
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
    expect(carriedMonth('/budget', {}, '/transactions')).toBeUndefined()
    expect(
      carriedMonth('/transactions', { month: 'all' }, '/budget'),
    ).toBeUndefined()
    // Not a month page, on either side.
    expect(
      carriedMonth('/transactions', { month: '2026-09' }, '/crypto'),
    ).toBeUndefined()
    expect(
      carriedMonth('/dashboard', { month: '2026-09' }, '/transactions'),
    ).toBeUndefined()
    // The page itself: its link resets it.
    expect(
      carriedMonth('/transactions', { month: '2026-09' }, '/transactions'),
    ).toBeUndefined()
  })
})

describe('isNavEntryActive', () => {
  const operations = NAV_ITEMS.find((item) => item.label === 'Opérations')!

  it('makes « Opérations » the entry of its pages (Résumé gone, 2026-12-12)', () => {
    expect(isNavEntryActive('/transactions', operations)).toBe(true)
    expect(isNavEntryActive('/transactions/42', operations)).toBe(true)
    expect(isNavEntryActive('/transactionsx', operations)).toBe(false)
    expect(isNavEntryActive('/budget', operations)).toBe(false)
  })

  it('carries the « À revoir » count on « Opérations », no Résumé left', () => {
    expect(NAV_ITEMS.map((item) => item.to)).not.toContain('/spending')
    expect(operations.badge).toBe('reviewCount')
  })
})

describe('the phone’s tab bar and Menu (#709)', () => {
  it('puts every page of the sidebar in a tab or a Menu tile, once', () => {
    const reachable = [...PHONE_TABS, ...MENU_ITEMS].map((item) => item.to)
    expect(reachable.sort()).toEqual(NAV_ITEMS.map((item) => item.to).sort())
    expect(PHONE_TABS.map((item) => item.tab?.label)).toEqual([
      'Accueil',
      'Budget',
      'Opérations',
    ])
    // Every tile has its hue.
    expect(MENU_ITEMS.every((item) => item.tone !== undefined)).toBe(true)
  })

  it('makes the right place current', () => {
    expect(currentPhoneTab('/dashboard')).toBe('/dashboard')
    // Prévision is a Menu tile, as in the phone app (#1551).
    expect(currentPhoneTab('/forecast')).toBe('/menu')
    expect(currentPhoneTab('/net-worth')).toBe('/dashboard')
    expect(currentPhoneTab('/transactions')).toBe('/transactions')
    expect(currentPhoneTab('/budget')).toBe('/budget')
    // Abonnements is a Menu tile, out of Budget (#942).
    expect(currentPhoneTab('/subscriptions')).toBe('/menu')
    // Everything else is reached from Menu.
    expect(currentPhoneTab('/menu')).toBe('/menu')
    expect(currentPhoneTab('/accounts/abc')).toBe('/menu')
    expect(currentPhoneTab('/settings/security')).toBe('/menu')
  })
})

describe('shownNavGroups (#982)', () => {
  const labels = (off: readonly string[]) =>
    shownNavGroups(NAV_GROUPS, (id) => !off.includes(id)).map((group) => [
      group.label,
      group.items.map((item) => `${item.label} ${item.to}`),
    ])

  it('keeps every entry while every module is on', () => {
    expect(
      shownNavGroups(NAV_GROUPS, () => true).flatMap((g) => g.items),
    ).toEqual(NAV_ITEMS)
  })

  it('leaves out the pages of switched-off modules, never the core', () => {
    const shown = labels([
      'subscriptions',
      'salary',
      'shared-expenses',
      'documents',
      'assistant',
    ]).flatMap(([, items]) => items)
    expect(shown).toEqual([
      'Tableau de bord /dashboard',
      'Budget /budget',
      'Opérations /transactions',
      'Bilans /month-review',
      'Prévision /forecast',
      'Patrimoine /accounts',
      'Réserves /reserves',
      'Relevés /import',
    ])
  })

  it('opens Bilans on the year without the month close, and drops it without both', () => {
    expect(labels(['month-close']).flatMap(([, items]) => items)).toContain(
      'Bilans /year-review',
    )
    const neither = labels(['month-close', 'year-review'])
    expect(neither.flatMap(([, items]) => items).join()).not.toContain('Bilans')
  })
})

describe('sidebarEntries (#1475)', () => {
  const names = (chosen: { bar: string[]; menu: string[] } | null) => {
    const { main, more } = sidebarEntries(NAV_GROUPS, chosen)
    return [main, more].map((items) => items.map((item) => item.label))
  }

  it('keeps six pages in the sidebar until the owner chooses', () => {
    expect(names(null)).toEqual([
      [
        'Tableau de bord',
        'Budget',
        'Opérations',
        'Abonnements',
        'Patrimoine',
        'Dépenses partagées',
      ],
      ['Bilans', 'Prévision', 'Réserves', 'Salaire', 'Relevés', 'Documents', 'Assistants'],
    ])
  })

  it('follows the owner’s lists and order, the dashboard always first', () => {
    const all = NAV_ITEMS.map((item) => item.to as string)
    const bar = ['/import', '/budget']
    const menu = all.filter((to) => !bar.includes(to)).reverse()
    const [main, more] = names({ bar, menu })
    expect(main).toEqual(['Tableau de bord', 'Relevés', 'Budget'])
    expect(more[0]).toBe('Assistants')
    expect(more).not.toContain('Tableau de bord')
    expect(more).toHaveLength(NAV_ITEMS.length - 3)
  })

  it('puts a page he has not placed where it is by default', () => {
    const [main, more] = names({ bar: ['/month-review'], menu: ['/budget'] })
    expect(main.slice(0, 3)).toEqual([
      'Tableau de bord',
      'Bilans',
      'Opérations',
    ])
    expect(more.slice(0, 2)).toEqual(['Budget', 'Prévision'])
  })

  it('knows Bilans by its own page while it opens on the year', () => {
    const groups = shownNavGroups(NAV_GROUPS, (id) => id !== 'month-close')
    const { main } = sidebarEntries(groups, {
      bar: ['/month-review'],
      menu: [],
    })
    expect(main.slice(0, 2).map((item) => item.to)).toEqual([
      '/dashboard',
      '/year-review',
    ])
  })
})
