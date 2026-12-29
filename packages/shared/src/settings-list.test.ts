import { describe, expect, it } from 'vitest'
import { PHOSPHOR } from './phosphor.gen'
import {
  modulesValue,
  pushValue,
  securityValue,
  settingBlocks,
  SETTINGS,
} from './settings-list'

describe('settingBlocks', () => {
  it('holds every setting but the users once, each with a drawn icon', () => {
    const shown = settingBlocks({ admin: false }).flatMap((b) => b.items)
    expect(new Set(shown).size).toBe(shown.length)
    expect([...shown, 'users'].sort()).toEqual(Object.keys(SETTINGS).sort())
    for (const { glyph } of Object.values(SETTINGS))
      expect(PHOSPHOR[glyph]).toMatch(/^M/)
  })

  it('leaves out what is hidden', () => {
    const shown = settingBlocks({
      admin: false,
      hidden: ['cars', 'install'],
    }).flatMap((b) => b.items)
    expect(shown).not.toContain('cars')
    expect(shown).not.toContain('install')
  })

  it('gives the admin account nothing that reads data (#704)', () => {
    expect(settingBlocks({ admin: true }).flatMap((b) => b.items)).toEqual([
      'security',
      'appearance',
      'users',
    ])
  })
})

describe('values', () => {
  it('asks only when something is to do', () => {
    expect(securityValue('key')).toEqual({
      words: '1 chose à faire',
      warn: true,
    })
    expect(securityValue('locked')?.warn).toBe(true)
    expect(securityValue('ok')).toBeUndefined()
    expect(securityValue(undefined)).toBeUndefined()
  })

  it('says where the notifications of this device stand', () => {
    expect(pushValue('on')?.words).toBe('Activées')
    expect(pushValue('off')?.words).toBe('Coupées')
    expect(pushValue('denied')?.words).toBe('Bloquées')
    expect(pushValue('unsupported')).toBeUndefined()
  })

  it('counts the modules that are on', () => {
    const on = { enabled: true }
    expect(modulesValue([on, on, { enabled: false }])?.words).toBe('2 activés')
    expect(modulesValue([on])?.words).toBe('1 activé')
    expect(modulesValue(null)).toBeUndefined()
  })
})
