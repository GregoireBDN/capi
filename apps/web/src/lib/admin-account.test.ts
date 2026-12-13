import { describe, expect, it } from 'vitest'
import { homeFor, isAdminAccount, isAdminPage } from './admin-account'

describe('admin account (#704)', () => {
  it('opens its own pages only', () => {
    for (const path of [
      '/settings/users',
      '/settings',
      '/settings/',
      '/settings/account',
      '/settings/security',
    ]) {
      expect(isAdminPage(path), path).toBe(true)
    }
    for (const path of [
      '/dashboard',
      '/spending',
      '/accounts/1',
      '/categories',
      '/settings/data',
      '/settings/danger',
      '/settings/access',
      '/assistants',
      '/import',
    ]) {
      expect(isAdminPage(path), path).toBe(false)
    }
  })

  it('starts on Utilisateurs; a regular account on the dashboard', () => {
    expect(isAdminAccount({ role: 'admin' })).toBe(true)
    expect(homeFor({ role: 'admin' })).toBe('/settings/users')
    expect(isAdminAccount({ role: 'user' })).toBe(false)
    expect(homeFor({ role: 'user' })).toBe('/dashboard')
  })
})
