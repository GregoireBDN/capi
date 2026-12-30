import { describe, expect, it } from 'vitest'
import { readDoor } from './door'

describe('readDoor', () => {
  it.each([
    [{}, 'capi'],
    [{ 'x-capi-site': 'admin' }, 'admin'],
    [{ 'x-capi-site': 'Admin' }, 'capi'],
    [{ 'x-capi-site': 'admin, admin' }, 'capi'],
    [{ 'x-capi-site': ['admin'] }, 'capi'],
    [undefined, 'capi'],
  ])('reads the site of %j as %s', (headers, site) => {
    expect(readDoor(headers).site).toBe(site)
  })

  it('reads the edge as `readEdge` does', () => {
    expect(readDoor({ 'x-capi-edge': 'public' }).edge).toBe('public')
    expect(readDoor({}, true)).toEqual({ edge: 'public', site: 'capi' })
  })
})
