import { describe, expect, it } from 'vitest'
import { appPath, readPush } from './push'

describe('readPush (#721)', () => {
  it('shows the title, the line and the page the server sent', () => {
    expect(
      readPush(
        JSON.stringify({
          title: 'Budget Courses dépassé',
          body: 'Ouvre Capi pour le détail',
          url: '/budget',
          badge: 3,
        }),
      ),
    ).toEqual({
      title: 'Budget Courses dépassé',
      options: {
        body: 'Ouvre Capi pour le détail',
        icon: '/icons/icon-192.png',
        data: { url: '/budget' },
      },
      badge: 3,
    })
  })

  it('always shows a notification, even for an empty or broken push', () => {
    for (const text of [null, '', 'pas du json', '42', '{"title":"  "}']) {
      const shown = readPush(text)
      expect(shown.title).toBe('Capi')
      expect(shown.options.data.url).toBe('/dashboard')
      expect(shown.badge).toBeNull()
    }
  })

  it('clears the badge on 0, ignores a badge that is not a count', () => {
    expect(readPush('{"title":"Essai","badge":0}').badge).toBe(0)
    expect(readPush('{"title":"Essai","badge":-1}').badge).toBeNull()
    expect(readPush('{"title":"Essai","badge":"3"}').badge).toBeNull()
  })
})

describe('appPath', () => {
  it('opens a page of the app, never another site', () => {
    expect(appPath('/review')).toBe('/review')
    expect(appPath('/')).toBe('/')
    expect(appPath('//exemple.test')).toBe('/dashboard')
    expect(appPath('/\\exemple.test')).toBe('/dashboard')
    expect(appPath('https://exemple.test')).toBe('/dashboard')
    expect(appPath(undefined)).toBe('/dashboard')
  })
})
