// `pnpm skill:version` (#1057): the « Capi » Skill's version, the date of its
// last change and a short hash of `skills/capi/`, written in `SKILL.md` (Claude
// reports it on its first call, so « Menu › Assistants » tells the owner when
// claude.ai holds an old copy) and in `@capi/shared` (what the app compares
// it with). `--check` (in `pnpm lint`) fails when a file of the Skill changed
// without a new version; `pnpm skill:zip` writes it before packing.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
export const SKILL_DIR = join(here, '../skills/capi')
const SHARED = join(here, '../packages/shared/src/skill-version.ts')

/** `2026-12-13.1a2b3c4`: the day of the change, then the hash. */
export const VERSION_PATTERN = /^\d{4}-\d{2}-\d{2}\.[0-9a-f]{7}$/
/** The sentence of `SKILL.md` that carries it. */
const LINE = /This Skill's version is `([^`]*)`/

function files(dir) {
  return readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((entry) => {
      if (entry.name.startsWith('.')) return []
      const path = join(dir, entry.name)
      return entry.isDirectory() ? files(path) : [path]
    })
}

/** The version written in a Skill's `SKILL.md`, or null. */
export function writtenVersion(skillDir = SKILL_DIR) {
  const skill = readFileSync(join(skillDir, 'SKILL.md'), 'utf8')
  const version = LINE.exec(skill)?.[1]
  return version && VERSION_PATTERN.test(version) ? version : null
}

/**
 * The short hash of the Skill's files, names and contents, the version
 * sentence left out (it would hash itself).
 */
export function skillHash(skillDir = SKILL_DIR) {
  const hash = createHash('sha256')
  for (const path of files(skillDir)) {
    const name = relative(skillDir, path).split(sep).join('/')
    let text = readFileSync(path, 'utf8')
    if (name === 'SKILL.md') text = text.replace(LINE, "This Skill's version")
    hash.update(`${name}\0${text}\0`)
  }
  return hash.digest('hex').slice(0, 7)
}

/** Today in Europe/Paris, `YYYY-MM-DD`. */
function parisToday(now) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(
    now,
  )
}

/**
 * The Skill's version: the written one while the hash still matches, else a
 * new one dated today.
 */
export function currentVersion(skillDir = SKILL_DIR, now = new Date()) {
  const hash = skillHash(skillDir)
  const written = writtenVersion(skillDir)
  if (written?.endsWith(`.${hash}`)) return written
  return `${parisToday(now)}.${hash}`
}

function sharedSource(version) {
  return `// Written by \`pnpm skill:version\` (#1057), checked by \`pnpm lint\`: never edit.
/** The « Capi » Skill's version (\`skills/capi/\`): the day it last changed and a
 * short hash of its files. Claude reports the one it holds. */
export const SKILL_VERSION = '${version}'
`
}

/** Writes the version in `SKILL.md` and `@capi/shared`; returns it. */
export function writeVersion(skillDir = SKILL_DIR, shared = SHARED) {
  const version = currentVersion(skillDir)
  const path = join(skillDir, 'SKILL.md')
  const skill = readFileSync(path, 'utf8')
  if (!LINE.test(skill))
    throw new Error("SKILL.md has no « This Skill's version is `…` » sentence")
  const next = skill.replace(LINE, `This Skill's version is \`${version}\``)
  if (next !== skill) writeFileSync(path, next)
  if (shared) writeFileSync(shared, sharedSource(version))
  return version
}

/** Why the written version is stale, or null when it is current. */
export function checkVersion(skillDir = SKILL_DIR, shared = SHARED) {
  const written = writtenVersion(skillDir)
  if (!written?.endsWith(`.${skillHash(skillDir)}`))
    return 'skills/capi/ changed without a new version: run `pnpm skill:version`'
  if (readFileSync(shared, 'utf8') !== sharedSource(written))
    return '@capi/shared SKILL_VERSION differs from SKILL.md: run `pnpm skill:version`'
  return null
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--check')) {
    const problem = checkVersion()
    if (problem) {
      console.error(problem)
      process.exit(1)
    }
  } else {
    console.warn(`Skill « capi » ${writeVersion()}`)
  }
}
