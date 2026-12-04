import { describe, expect, it } from 'vitest'
import { readVersionReply, readWorkerRequest, versionReply } from './messages'

describe('readWorkerRequest', () => {
  it('reads the two requests', () => {
    expect(readWorkerRequest({ type: 'SKIP_WAITING' })).toBe('SKIP_WAITING')
    expect(readWorkerRequest({ type: 'GET_VERSION' })).toBe('GET_VERSION')
  })

  it.each([null, undefined, 'SKIP_WAITING', {}, { type: 'OTHER' }])(
    'ignores %o',
    (data) => {
      expect(readWorkerRequest(data)).toBeNull()
    },
  )
})

describe('readVersionReply', () => {
  it('reads the build id of a reply', () => {
    expect(readVersionReply(versionReply('b1'))).toBe('b1')
  })

  it.each([
    null,
    'b1',
    { type: 'VERSION' },
    { type: 'VERSION', build: '' },
    { type: 'VERSION', build: 3 },
    { type: 'OTHER', build: 'b1' },
  ])('ignores %o', (data) => {
    expect(readVersionReply(data)).toBeNull()
  })
})
