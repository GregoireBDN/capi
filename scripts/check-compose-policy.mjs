#!/usr/bin/env node
// Compose policy gate (#918): runs deploy/test-compose-policy.sh, which checks
// that deploy/check-compose-policy.sh refuses every setting that gives a
// container the host (privileged, host namespaces, capabilities, bind mounts,
// the Docker socket) and that the repository's compose files (production,
// staging, previews, the preview panel) pass it. Run by `pnpm lint`, so every
// pull request is checked in CI, whatever files it changes: the deploy runs
// those files as root on the server (C1 of docs/security/audit-2026-11-14.md).
//
// Needs bash and python3. Without `docker compose` (a laptop without Docker)
// the repository's files are skipped, except in CI, where that fails.
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const result = spawnSync(
  'bash',
  [join(root, 'deploy/test-compose-policy.sh')],
  {
    cwd: root,
    encoding: 'utf8',
  },
)
const output = `${result.stdout ?? ''}${result.stderr ?? ''}`
if (result.error || result.status !== 0) {
  process.stderr.write(output)
  console.error('compose policy: failed (deploy/test-compose-policy.sh, #918)')
  process.exit(1)
}
if (process.env.CI && /^skip /m.test(output)) {
  process.stderr.write(output)
  console.error('compose policy: docker compose is required in CI (#918)')
  process.exit(1)
}
console.log(
  /^skip /m.test(output)
    ? 'compose policy: rules ok, compose files skipped (no docker compose)'
    : 'compose policy: ok',
)
