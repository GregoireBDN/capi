import { fork } from 'node:child_process'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Heap bound of the import readers at the upload limit (#859): 5 MB of
 * short lines once took ~1.4 GB of heap and killed the API (a 512 MB
 * container) for every user. `import-heap.child.ts` runs the readers the way
 * the import routes do, in a process whose heap is capped: past the cap it
 * dies of it, as the API did, and this spec fails.
 */

/** The child's heap: tsx and the readers fit in it, 5 MB read whole would not. */
const HEAP_MB = 192

interface ChildResult {
  code: number | null
  read: string[]
  refused: string[]
}

function runChild(all: boolean): Promise<ChildResult> {
  return new Promise((resolve, reject) => {
    const child = fork(
      join(__dirname, 'import-heap.child.ts'),
      all ? ['--all'] : [],
      {
        execArgv: ['--import', 'tsx', `--max-old-space-size=${HEAP_MB}`],
        stdio: ['ignore', 'pipe', 'ignore', 'ipc'],
      },
    )
    let out = ''
    child.stdout?.on('data', (chunk: Buffer) => (out += chunk.toString()))
    child.on('error', reject)
    child.on('exit', (code) => {
      const line = out.trim().split('\n').at(-1)
      const parsed = line?.startsWith('{')
        ? (JSON.parse(line) as Omit<ChildResult, 'code'>)
        : { read: [], refused: [] }
      resolve({ code, ...parsed })
    })
  })
}

describe('fuzz: import readers stay within a small heap (#859)', () => {
  it(`reads or refuses every worst-case file within ${HEAP_MB} MB of heap`, async () => {
    const result = await runChild(Boolean(process.env.FUZZ_BIG))
    expect(result.code, 'the child ran out of heap').toBe(0)
    // The files that killed the API are refused by the line cap…
    for (const route of ['bank, CIC header', 'inspect', 'Binance']) {
      expect(result.refused).toContain(`${route}, blank lines`)
      expect(result.refused).toContain(`${route}, many short rows`)
    }
    // …and a real-looking export just under it is read in full.
    expect(result.read).toContain('bank, a CIC export at the line cap')
  }, 120_000)
})
