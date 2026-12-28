// node --test scripts/mobile-preview/lib.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  CUT_MARKER,
  MARKER,
  PRODUCTION_CHANNEL,
  STAGING_CHANNEL,
  apiOrigin,
  appAddress,
  askedOf,
  buildPlan,
  channelOf,
  checkedBundle,
  checkedServer,
  commentBody,
  cutBody,
  productionSummary,
  publishChannel,
  plannedEas,
  publishedConfig,
  pullOf,
  releaseOf,
  stagingSummary,
  targetOf,
  testSteps,
  trustedConfig,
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

test('the app talks to its preview only when the API changes', () => {
  const servers = { preview: 'https://preview', staging: 'https://staging' }
  for (const file of ['apps/api/src/a.ts', 'packages/shared/src/a.ts'])
    assert.equal(
      apiOrigin(['apps/mobile/a.tsx', file], servers),
      'https://preview',
    )
  for (const file of ['apps/mobile/a.tsx', 'apps/web/a.tsx', 'docs/a.md'])
    assert.equal(apiOrigin([file], servers), 'https://staging')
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

test('a pull request event only publishes on its own channel', () => {
  const main = 'refs/heads/main'
  const pull = { event: 'pull_request', pull: 12, ref: 'refs/pull/12/merge' }
  assert.equal(publishChannel(pull), 'pr-12')
  assert.equal(publishChannel({ ...pull, release: '' }), 'pr-12')
  assert.equal(publishChannel({ ...pull, ref: main }), 'pr-12')
  assert.equal(
    publishChannel({ ...pull, event: 'pull_request_target' }),
    'pr-12',
  )
  // Whatever the run was told, never production's or staging's.
  assert.throws(
    () => publishChannel({ ...pull, release: 'v0.14.0' }),
    /cannot publish a release/,
  )
  for (const number of [null, undefined, 0, -1, 1.5, '12', 'production'])
    assert.throws(
      () => publishChannel({ ...pull, pull: number }),
      /names no pull request/,
    )
})

test("staging's and production's channels are published from main alone", () => {
  const main = 'refs/heads/main'
  assert.equal(publishChannel({ event: 'push', ref: main }), STAGING_CHANNEL)
  assert.equal(
    publishChannel({ event: 'workflow_run', ref: main, release: 'v0.14.0' }),
    PRODUCTION_CHANNEL,
  )
  assert.equal(
    publishChannel({
      event: 'workflow_dispatch',
      ref: main,
      release: 'v0.14.0',
    }),
    PRODUCTION_CHANNEL,
  )
  for (const ref of ['refs/heads/feat/1-x', 'refs/pull/12/merge', undefined])
    assert.throws(
      () => publishChannel({ event: 'push', ref, release: 'v0.14.0' }),
      /only main does/,
    )
  // A number beside another event changes nothing.
  assert.equal(
    publishChannel({ event: 'push', ref: main, pull: 12 }),
    STAGING_CHANNEL,
  )
  assert.throws(
    () =>
      publishChannel({
        event: 'workflow_dispatch',
        ref: main,
        release: 'main',
      }),
    /not a release tag/,
  )
})

test('a build cannot make eas-cli load a file or choose the project', () => {
  const { expo } = trustedConfig(
    {
      expo: {
        name: 'Autre',
        slug: 'autre',
        owner: 'someone',
        sdkVersion: '58.0.0',
        runtimeVersion: 'exposdk:1.0.0',
        scheme: 'capi',
        plugins: ['./dist/_expo/x.js'],
        hooks: { postPublish: [{ file: './dist/x.js' }] },
        updates: { url: 'https://elsewhere.example' },
        extra: { router: {}, eas: { projectId: 'other' } },
        _internal: { projectRoot: '/home' },
      },
    },
    { name: 'Capi', slug: 'capi', plugins: ['expo-router'] },
  )
  assert.deepEqual(expo, {
    name: 'Capi',
    slug: 'capi',
    sdkVersion: '58.0.0',
    runtimeVersion: 'exposdk:58.0.0',
    scheme: 'capi',
    extra: { router: {} },
  })
  for (const packed of [
    null,
    {},
    { expo: { sdkVersion: '58' } },
    { expo: { sdkVersion: ['58.0.0'] } },
  ])
    assert.throws(
      () => trustedConfig(packed, { name: 'Capi', slug: 'capi' }),
      /no Expo SDK version/,
    )
})

test('a bundle only lists files of its own folder', () => {
  const metadata = (bundle, path) => ({
    fileMetadata: { ios: { bundle, assets: [{ path, ext: 'png' }] } },
  })
  checkedBundle(metadata('_expo/static/js/ios/entry-abc.js', 'assets/abc'))
  for (const [bundle, path] of [
    ['../../etc/passwd', 'assets/abc'],
    ['_expo/entry.js', 'assets/../../x'],
    ['_expo/entry.js', '/etc/passwd'],
    ['_expo\\..\\..\\x', 'assets/abc'],
    ['C:\\x', 'assets/abc'],
    ['_expo/entry.js', 12],
    ['', 'assets/abc'],
  ])
    assert.throws(
      () => checkedBundle(metadata(bundle, path)),
      /outside its folder/,
    )
  for (const empty of [null, {}, { fileMetadata: {} }])
    assert.throws(() => checkedBundle(empty), /lists no bundle/)
})

test('a build only names a server of its own', () => {
  const domain = 'example.test'
  const pull = { domain, pull: 12 }
  assert.equal(
    checkedServer('https://capi-pr-12.example.test', pull),
    'https://capi-pr-12.example.test',
  )
  checkedServer('https://capi-staging.example.test', pull)
  checkedServer('https://capi-staging.example.test', { domain })
  checkedServer('https://capi.example.test', { domain, release: 'v0.14.0' })
  for (const [server, context] of [
    ['https://capi.example.test', pull],
    ['https://capi-pr-13.example.test', pull],
    ['https://capi-pr-12.example.test', { domain }],
    ['https://capi-staging.example.test', { domain, release: 'v0.14.0' }],
    ['https://x) [lien](https://elsewhere.example', pull],
    [undefined, pull],
  ])
    assert.throws(() => checkedServer(server, context), /not its own/)
})

const plan = {
  profile: 'production',
  release: 'v0.16.0',
  build: 42,
  projectId: '00000000-0000-4000-8000-000000000001',
  ascAppId: '6400000001',
}

test('a signed build names its release, number, project and app', () => {
  assert.deepEqual(buildPlan(plan), {
    profile: 'production',
    ascAppId: '6400000001',
    env: {
      APP_VERSION: 'v0.16.0',
      APP_BUILD: '42',
      EAS_PROJECT_ID: plan.projectId,
    },
  })
  for (const wrong of [
    { profile: 'development' },
    { release: 'main' },
    { release: undefined },
    { build: 0 },
    { build: '1.5' },
    { projectId: 'capi' },
    { projectId: undefined },
    { ascAppId: '' },
    { ascAppId: 'cloud.gbodin.capi' },
  ])
    assert.throws(() => buildPlan({ ...plan, ...wrong }))
})

test('the plan is written in the profile that is built, and only there', () => {
  const eas = {
    cli: { appVersionSource: 'local' },
    build: {
      production: { channel: 'production', env: { APP_VARIANT: 'production' } },
      staging: { env: { APP_VARIANT: 'staging' } },
    },
  }
  const planned = plannedEas(eas, buildPlan(plan))
  assert.deepEqual(planned.build.production, {
    channel: 'production',
    env: {
      APP_VARIANT: 'production',
      APP_VERSION: 'v0.16.0',
      APP_BUILD: '42',
      EAS_PROJECT_ID: plan.projectId,
    },
  })
  assert.deepEqual(planned.build.staging, eas.build.staging)
  assert.deepEqual(planned.submit, {
    production: { ios: { ascAppId: '6400000001' } },
  })
  assert.equal(planned.cli, eas.cli)
  assert.throws(() => plannedEas({ build: {} }, buildPlan(plan)))
})

test('the panel asks to publish or to cut one pull request, nothing else', () => {
  assert.deepEqual(askedOf({ number: 12, do: 'cut', id: 'a1' }), {
    number: 12,
    action: 'cut',
  })
  for (const number of [null, 0, -1, 1.5, '12', 'staging', 1234567])
    assert.throws(
      () => askedOf({ number, do: 'publish' }),
      /names no pull request/,
    )
  for (const action of [undefined, 'delete', 'production'])
    assert.throws(() => askedOf({ number: 12, do: action }), /neither/)
  assert.throws(() => askedOf(undefined), /names no pull request/)
})

test('an app asked from the panel only goes on its own channel', () => {
  const asked = { event: 'repository_dispatch', ref: 'refs/heads/main' }
  assert.equal(publishChannel({ ...asked, pull: 12 }), 'pr-12')
  // Without a number, never staging's.
  assert.throws(() => publishChannel(asked), /names no pull request/)
})

test('a push does not publish again what was cut, the panel does', () => {
  const repository = 'me/app'
  const pull = {
    number: 12,
    state: 'open',
    head: { sha: 'abc', repo: { full_name: repository } },
  }
  const go = (more) => targetOf({ pull, repository, ...more }).go
  assert.deepEqual(targetOf({ pull, repository }), { go: true, sha: 'abc' })
  assert.equal(go({ said: `${MARKER} published` }), true)
  assert.equal(go({ said: cutBody() }), false)
  assert.equal(go({ said: cutBody(), asked: { action: 'publish' } }), true)
  assert.equal(go({ asked: { action: 'cut' } }), false)
  assert.throws(() => go({ pull: { ...pull, state: 'closed' } }), /not open/)
  for (const repo of [null, { full_name: 'other/app' }])
    assert.throws(
      () => go({ pull: { ...pull, head: { sha: 'abc', repo } } }),
      /fork/,
    )
})

test('the comment of a cut app is found again and gives no address', () => {
  assert.ok(cutBody().startsWith(`${MARKER}\n${CUT_MARKER}`))
  assert.ok(!cutBody().includes('exp://'))
})
