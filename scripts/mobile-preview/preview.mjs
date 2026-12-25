#!/usr/bin/env node
// The app of a pull request, of main for staging, or of a release for
// production, opened on the phone with Expo Go (#1328, #1424). With PR_NUMBER
// it is a pull request's, with RELEASE (vX.Y.Z) that release's, else main's.
// APP_DIR names the app's folder when it is not this checkout's: a release's
// app is built from its tag, with main's copy of these scripts.
//   preview.mjs pack <dir>      build the app and gather what is published
//   preview.mjs publish <dir>   publish it on Expo and write <dir>/published.json
//   preview.mjs comment <dir>   post the QR code on the pull request
//   preview.mjs summary <dir>   write main's or the release's QR code in the run's summary
//   preview.mjs sweep           remove what closed pull requests published
// Run by .github/workflows/mobile-preview.yml, one command per job so that the
// Expo token never meets the pull request's code: only `publish` and `sweep`
// read EXPO_TOKEN, and they run nothing of the app.
// Runbook: docs/runbooks/mobile-previews.md.
import { execFileSync } from 'node:child_process'
import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  MARKER,
  PRODUCTION_CHANNEL,
  STAGING_CHANNEL,
  apiOrigin,
  channelOf,
  commentBody,
  productionSummary,
  publishedConfig,
  pullOf,
  releaseOf,
  stagingSummary,
  testSteps,
} from './lib.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const APP = resolve(process.env.APP_DIR || join(HERE, '../../apps/mobile'))

/** The release whose app this run publishes for production, or null. */
const release = () =>
  process.env.RELEASE ? releaseOf(process.env.RELEASE) : null

const readJson = (...path) => JSON.parse(readFileSync(join(...path), 'utf8'))
const writeJson = (value, ...path) =>
  writeFileSync(join(...path), `${JSON.stringify(value, null, 2)}\n`)

function env(name) {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not set`)
  return value
}

async function github(path, options = {}) {
  const url = `https://api.github.com/repos/${env('GITHUB_REPOSITORY')}/${path}`
  const response = await fetch(url, {
    ...options,
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${env('GH_TOKEN')}`,
    },
  })
  if (!response.ok) throw new Error(`GitHub ${path}: ${response.status}`)
  return response.json()
}

async function allPages(path) {
  const rows = []
  for (let page = 1; ; page++) {
    const batch = await github(`${path}?per_page=100&page=${page}`)
    rows.push(...batch)
    if (batch.length < 100) return rows
  }
}

/** Runs eas-cli in `cwd` and reads its JSON answer. */
function eas(cwd, ...args) {
  const out = execFileSync(
    join(HERE, 'node_modules/.bin/eas'),
    [...args, '--json', '--non-interactive'],
    {
      cwd,
      encoding: 'utf8',
      env: { ...process.env, EAS_NO_VCS: '1', EAS_PROJECT_ROOT: cwd },
      stdio: ['ignore', 'pipe', 'inherit'],
    },
  )
  return JSON.parse(out)
}

/**
 * Links `cwd` to the Expo project named by its slug, created the first time.
 * The token must reach one account only: `--force` would take the first one.
 */
const link = (cwd) => eas(cwd, 'init', '--force', '--no-icon')

/**
 * The server the app is built for: a release's app talks to production,
 * main's always to staging.
 */
async function serverOf(number) {
  if (release()) return `https://capi.${env('PREVIEW_DOMAIN')}`
  const staging = `https://capi-staging.${env('PREVIEW_DOMAIN')}`
  if (!number) return staging
  const files = await allPages(`pulls/${number}/files`)
  return apiOrigin(
    files.map((file) => file.filename),
    { preview: `https://capi-pr-${number}.${env('PREVIEW_DOMAIN')}`, staging },
  )
}

async function pack(dir) {
  const server = await serverOf(process.env.PR_NUMBER)
  const expo = (args, options) =>
    execFileSync('pnpm', ['exec', 'expo', ...args], {
      cwd: APP,
      env: { ...process.env, EXPO_PUBLIC_API_URL: server },
      ...options,
    })
  mkdirSync(dir, { recursive: true })
  // Expo Go runs plain JavaScript, not Hermes bytecode.
  expo(
    ['export', '-p', 'ios', '--no-bytecode', '--output-dir', join(dir, 'dist')],
    { stdio: 'inherit' },
  )
  const config = JSON.parse(
    expo(['config', '--json', '--type', 'public'], { encoding: 'utf8' }),
  )
  writeJson(publishedConfig(config), dir, 'app.json')
  // eas-cli only looks for the name: the module is inside Expo Go.
  writeJson(
    { name: config.slug, dependencies: { 'expo-updates': '*' } },
    dir,
    'package.json',
  )
  writeJson({ server }, dir, 'pack.json')
}

function publish(dir) {
  const number = process.env.PR_NUMBER
  const channel = release()
    ? PRODUCTION_CHANNEL
    : number
      ? channelOf(number)
      : STAGING_CHANNEL
  const { projectId } = link(dir)
  const { name, runtimeVersion } = readJson(dir, 'app.json').expo
  eas(
    dir,
    'update',
    ...['--channel', channel, '--environment', 'preview', '--platform', 'ios'],
    ...['--input-dir', 'dist', '--skip-bundler'],
    ...['--message', `${channel} ${release() ?? env('HEAD_SHA').slice(0, 7)}`],
  )
  writeJson({ name, projectId, runtimeVersion, channel }, dir, 'published.json')
}

async function comment(dir) {
  const number = env('PR_NUMBER')
  const pull = await github(`pulls/${number}`)
  const body = commentBody({
    published: readJson(dir, 'published.json'),
    server: readJson(dir, 'pack.json').server,
    commit: env('HEAD_SHA'),
    steps: testSteps(pull.body),
  })
  const mine = (await allPages(`issues/${number}/comments`)).find(
    (row) =>
      row.user.login === 'github-actions[bot]' && row.body.startsWith(MARKER),
  )
  await github(
    mine ? `issues/comments/${mine.id}` : `issues/${number}/comments`,
    { method: mine ? 'PATCH' : 'POST', body: JSON.stringify({ body }) },
  )
}

function summary(dir) {
  const published = readJson(dir, 'published.json')
  const { server } = readJson(dir, 'pack.json')
  const text = release()
    ? productionSummary({ published, server, release: release() })
    : stagingSummary({ published, server, commit: env('HEAD_SHA') })
  appendFileSync(env('GITHUB_STEP_SUMMARY'), `${text}\n`)
}

/** Every closed pull request, not only this one: a missed run catches up. */
async function sweep() {
  const dir = mkdtempSync(join(tmpdir(), 'mobile-preview-'))
  const { name, slug } = readJson(APP, 'app.json').expo
  writeJson({ name: slug }, dir, 'package.json')
  // eas-cli wants an SDK version; nothing is published from here.
  writeJson({ expo: { name, slug, sdkVersion: '58.0.0' } }, dir, 'app.json')
  link(dir)
  const lists = {
    channel: eas(dir, 'channel:list', '--limit', '25').currentPage,
    branch: eas(dir, 'branch:list', '--limit', '100'),
  }
  // A pull request's channel and branch are looked at apart, so that a
  // removal cut halfway is finished by the next run.
  for (const [kind, rows] of Object.entries(lists)) {
    for (const { name } of rows) {
      const number = pullOf(name)
      if (!number) continue
      const { state } = await github(`pulls/${number}`)
      if (state !== 'closed') continue
      eas(dir, `${kind}:delete`, name)
      console.log(`${kind} ${name}: removed`)
    }
  }
}

const commands = { pack, publish, comment, summary, sweep }
const [command, dir] = process.argv.slice(2)
if (!commands[command] || (command !== 'sweep' && !dir)) {
  console.error('usage: preview.mjs pack|publish|comment|summary <dir> | sweep')
  process.exit(2)
}
await commands[command](dir && resolve(dir))
