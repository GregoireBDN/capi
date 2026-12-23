import { expect, it } from 'vitest'
import { serverMark } from './server'

it('names every server but production', () => {
  expect(serverMark('https://capi.example.org')).toBeNull()
  expect(serverMark('https://capi-staging.example.org')?.label).toBe('Staging')
  expect(serverMark('https://capi-pr-12.example.org')?.label).toBe('Aperçu 12')
  expect(serverMark('http://192.168.1.4:3000')?.label).toBe('Local')
  expect(serverMark('')?.label).toBe('Local')
})
