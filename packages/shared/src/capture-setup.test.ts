import { describe, expect, it } from 'vitest'
import {
  CAPTURE_GUIDES,
  captureGuide,
  firstWayToDo,
  installBack,
  openShortcut,
  readyHeard,
  waysCount,
  wayWorks,
} from './capture-setup'

describe('CAPTURE_GUIDES', () => {
  it('holds the three ways, each with its shortcut', () => {
    expect(CAPTURE_GUIDES.map(({ key, shortcut }) => [key, shortcut])).toEqual([
      ['apple_pay', 'capi'],
      ['siri', 'capi'],
      ['image', 'image'],
    ])
  })

  it('leaves a switch to turn on for the payments only', () => {
    expect(
      CAPTURE_GUIDES.filter(({ ready }) => ready.switchOn).map((g) => g.key),
    ).toEqual(['apple_pay'])
  })

  it('never says « clé » nor « adresse »', () => {
    expect(JSON.stringify(CAPTURE_GUIDES)).not.toMatch(/clé|adresse/i)
  })
})

describe('captureGuide', () => {
  it('finds a guide by its key, and nothing for another word', () => {
    expect(captureGuide('siri')?.title).toBe('En le disant')
    expect(captureGuide('android')).toBeUndefined()
    expect(captureGuide(undefined)).toBeUndefined()
  })
})

describe('the ways that work', () => {
  const [pay, siri, image] = CAPTURE_GUIDES

  it('ticks a way once Capi received a payment by it', () => {
    expect(wayWorks(pay, [])).toBe(false)
    expect(wayWorks(pay, ['apple_pay'])).toBe(true)
    expect(wayWorks(siri, ['apple_pay'])).toBe(false)
    // A screenshot or a receipt photo: the same shortcut.
    expect(wayWorks(image, ['photo'])).toBe(true)
    expect(wayWorks(image, ['screenshot'])).toBe(true)
  })

  it('counts them for the big figure', () => {
    expect(waysCount([])).toEqual({ done: 0, of: 3 })
    expect(waysCount(['screenshot', 'photo', 'dictation'])).toEqual({
      done: 2,
      of: 3,
    })
  })

  it('shows first the first way left to do', () => {
    expect(firstWayToDo([]).key).toBe('apple_pay')
    expect(firstWayToDo(['apple_pay']).key).toBe('siri')
    expect(firstWayToDo(['apple_pay', 'dictation', 'photo']).key).toBe(
      'apple_pay',
    )
  })
})

describe('setting a way up', () => {
  it('goes one back each time', () => {
    expect(installBack('ready')).toBe('link')
    expect(installBack('identity')).toBe('link')
    expect(installBack('link')).toBe('install')
  })

  it('reads what is left in order', () => {
    expect(readyHeard(captureGuide('image')!.ready)).toBe(
      'C’est prêt, Sur une image, touche Partager, Choisis Capi-capture',
    )
  })

  it('opens the shortcut itself, by its name', () => {
    expect(openShortcut('capi')).toBe('shortcuts://open-shortcut?name=Capi')
  })
})
