// node --test scripts/mobile-preview/lib.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  MARKER,
  PRODUCTION_CHANNEL,
  STAGING_CHANNEL,
  apiOrigin,
  appAddress,
  channelOf,
  commentBody,
  productionSummary,
  publishedConfig,
  pullOf,
  releaseOf,
  stagingSummary,
  testSteps,
} from './lib.mjs'

const published = {
  name: 'Capi',
  projectId: '00000000-0000-4000-8000-000000000001',
  runtimeVersion: 'exposdk:58.0.0',
  channel: 'pr-12',
}

test('only a channel named by this tool belongs to a pull request', () => {
  assert.equal(pullOf(channelOf(12)), 12)
  for (const name of [
    STAGING_CHANNEL,
    PRODUCTION_CHANNEL,
    'main',
    'pr-',
    'pr-0',
    'pr-12-old',
  ])
    assert.equal(pullOf(name), null)
})

test('the app talks to its preview when the pull request has one', () => {
  const servers = { preview: 'https://preview', staging: 'https://staging' }
  assert.equal(apiOrigin(['apps/mobile/a.tsx'], servers), 'https://preview')
  assert.equal(apiOrigin(['packages/ui/a.tsx'], servers), 'https://preview')
  assert.equal(
    apiOrigin(['scripts/mobile-preview/lib.mjs', 'docs/a.md'], servers),
    'https://staging',
  )
})

test('the published config is made for Expo Go and holds no local path', () => {
  const { expo } = publishedConfig({
    name: 'Capi',
    slug: 'capi',
    sdkVersion: '58.0.0',
    plugins: ['expo-router'],
    _internal: { projectRoot: '/home' },
  })
  assert.deepEqual(expo, {
    name: 'Capi',
    slug: 'capi',
    sdkVersion: '58.0.0',
    runtimeVersion: 'exposdk:58.0.0',
  })
})

test('the address asks for the latest version of the channel', () => {
  assert.equal(
    appAddress(published),
    'exp://u.expo.dev/00000000-0000-4000-8000-000000000001?runtime-version=exposdk%3A58.0.0&channel-name=pr-12',
  )
})

test('the steps are the « À tester » section, without its comments', () => {
  const body =
    '## Aperçu\r\nTitre\r\n\r\n## À tester\r\n<!-- aide -->\r\n1. Accueil → le mois\r\n2. « + » → le clavier\r\n\r\n## How tested\r\nx'
  assert.equal(testSteps(body), '1. Accueil → le mois\n2. « + » → le clavier')
  assert.equal(testSteps('## Summary\nx'), '')
  assert.equal(testSteps(null), '')
})

test('the comment carries the code, the server and the steps', () => {
  const shared = { published, commit: 'abcdef1234', server: 'https://s' }
  const body = commentBody({ ...shared, steps: '1. Accueil' })
  assert.ok(body.startsWith(MARKER))
  assert.ok(body.includes('channel=pr-12"'))
  assert.ok(body.includes('`abcdef1`'))
  assert.ok(body.endsWith('**À tester**\n\n1. Accueil'))
  assert.ok(!commentBody({ ...shared, steps: '' }).includes('À tester'))
})

test("the summary of main's app gives the address of the staging channel", () => {
  const body = stagingSummary({
    published: { ...published, channel: STAGING_CHANNEL },
    commit: '0123456789abcdef',
    server: 'https://staging',
  })
  assert.match(body, /channel-name=staging`/)
  assert.match(body, /Commit `0123456`, serveur https:\/\/staging /)
})

test("production's app only takes a release tag", () => {
  assert.equal(releaseOf('v0.14.0'), 'v0.14.0')
  for (const version of [
    '',
    'main',
    '0.14.0',
    'v0.14',
    'v0.14.0-rc1',
    'v1.2.3\n',
  ])
    assert.throws(() => releaseOf(version), /not a release tag/)
})

test("the summary of a release's app gives the address of the production channel", () => {
  const body = productionSummary({
    published: { ...published, channel: PRODUCTION_CHANNEL },
    release: 'v0.14.0',
    server: 'https://capi',
  })
  assert.match(body, /channel-name=production`/)
  assert.match(body, /Version `v0\.14\.0`, serveur https:\/\/capi /)
})
