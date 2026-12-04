/**
 * `pnpm skill:zip` (#695) builds the zip the owner uploads to claude.ai after
 * every change to `skills/capi/`: it must hold `SKILL.md` and every reference
 * file, as they are, under `capi/`.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { inflateRawSync } from 'node:zlib'
import { afterAll, describe, expect, it } from 'vitest'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..')
const SKILL_DIR = join(ROOT, 'skills/capi')

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith('.')) return []
    const path = join(dir, entry.name)
    return entry.isDirectory() ? files(path) : [path]
  })
}

/** Reads a ZIP's entries from its central directory. */
function entries(zip: Buffer): Map<string, Buffer> {
  const end = zip.length - 22
  expect(zip.readUInt32LE(end)).toBe(0x06054b50)
  const count = zip.readUInt16LE(end + 10)
  let at = zip.readUInt32LE(end + 16)
  const out = new Map<string, Buffer>()
  for (let i = 0; i < count; i++) {
    expect(zip.readUInt32LE(at)).toBe(0x02014b50)
    const size = zip.readUInt32LE(at + 20)
    const nameLength = zip.readUInt16LE(at + 28)
    const offset = zip.readUInt32LE(at + 42)
    const name = zip.subarray(at + 46, at + 46 + nameLength).toString()
    const data = offset + 30 + zip.readUInt16LE(offset + 26)
    out.set(name, inflateRawSync(zip.subarray(data, data + size)))
    at += 46 + nameLength
  }
  return out
}

describe('pnpm skill:zip (#695)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'skill-zip-'))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  function build(name: string): Buffer {
    const out = join(dir, name)
    execFileSync(process.execPath, ['scripts/skill-zip.mjs', out], {
      cwd: ROOT,
      stdio: 'ignore',
    })
    return readFileSync(out)
  }

  it('holds SKILL.md and every reference file, as they are', () => {
    const zip = entries(build('a.zip'))
    const expected = files(SKILL_DIR).map(
      (path) => `capi/${relative(SKILL_DIR, path).split(sep).join('/')}`,
    )
    expect(expected).toContain('capi/SKILL.md')
    expect(expected.some((name) => name.startsWith('capi/references/'))).toBe(
      true,
    )
    expect([...zip.keys()].sort()).toEqual(expected.sort())
    for (const name of expected) {
      expect(zip.get(name)).toEqual(
        readFileSync(join(SKILL_DIR, name.slice('capi/'.length))),
      )
    }
  })

  it('gives the same bytes for the same Skill', () => {
    expect(build('b.zip').equals(build('c.zip'))).toBe(true)
  })
})
