#!/usr/bin/env node
// The signed app, built on Expo's Macs and sent to TestFlight (#1350).
//   PROFILE      production or staging (apps/mobile/eas.json)
//   RELEASE      the release the app is the version of (vX.Y.Z)
//   APP_BUILD    a number that only grows: the run's
//   EAS_PROJECT_ID, ASC_APP_ID   Expo's project and the App Store Connect app
//   APP_DIR      the app's folder when it is not this checkout's (a tag's)
//   EXPO_TOKEN   the owner's Expo token, read by eas-cli
// Run by .github/workflows/mobile-build.yml from main or a release's tag
// only, never from a pull request. The signing key and the App Store Connect
// key stay at Expo, set once by the owner (docs/runbooks/mobile-builds.md).
import { execFileSync } from 'node:child_process'
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildPlan, plannedEas } from './lib.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const APP = resolve(process.env.APP_DIR || join(HERE, '../../apps/mobile'))

const plan = buildPlan({
  profile: process.env.PROFILE,
  release: process.env.RELEASE,
  build: process.env.APP_BUILD,
  projectId: process.env.EAS_PROJECT_ID,
  ascAppId: process.env.ASC_APP_ID,
})

const file = join(APP, 'eas.json')
const eas = plannedEas(JSON.parse(readFileSync(file, 'utf8')), plan)
writeFileSync(file, `${JSON.stringify(eas, null, 2)}\n`)

// The whole repository is sent, as its .gitignore leaves it: the app needs
// the workspace's packages. `--no-wait`: the build and the upload to
// TestFlight go on at Expo, the run does not hold a machine meanwhile.
const out = execFileSync(
  join(HERE, 'node_modules/.bin/eas'),
  [
    ...['build', '--platform', 'ios', '--profile', plan.profile],
    ...['--auto-submit', '--no-wait', '--non-interactive', '--json'],
  ],
  {
    cwd: APP,
    encoding: 'utf8',
    env: {
      ...process.env,
      ...eas.build[plan.profile].env,
      EAS_NO_VCS: '1',
      EAS_PROJECT_ROOT: resolve(APP, '../..'),
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  },
)
const [{ id }] = JSON.parse(out)
if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error('Expo named no build')
const text = `**Capi ${plan.env.APP_VERSION} (${plan.env.APP_BUILD}), ${plan.profile}**: the build is running at Expo, then goes to TestFlight by itself. Build \`${id}\`.`
console.log(text)
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`)
