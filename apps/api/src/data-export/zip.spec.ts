import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { unzip, zip } from './zip'

describe('zip', () => {
  const files = [
    { path: 'LISEZMOI.txt', content: 'Bonjour\n' },
    { path: 'tables/comptes é.csv', content: 'a;b\r\n1;2\r\n'.repeat(500) },
    { path: 'vide.csv', content: '' },
  ]

  it('reads back every file, names in UTF-8', () => {
    const read = unzip(zip(files))
    expect([...read.keys()]).toEqual(files.map((f) => f.path))
    for (const f of files) expect(read.get(f.path)!.toString()).toBe(f.content)
  })

  it('compresses', () => {
    expect(zip(files).length).toBeLessThan(files[1].content.length / 5)
  })

  it.skipIf(!hasUnzip())('is a valid archive for `unzip -t`', () => {
    const dir = mkdtempSync(join(tmpdir(), 'capi-zip-'))
    const path = join(dir, 'export.zip')
    writeFileSync(path, zip(files))
    expect(() => execFileSync('unzip', ['-tq', path])).not.toThrow()
  })
})

function hasUnzip(): boolean {
  try {
    execFileSync('unzip', ['-v'], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}
