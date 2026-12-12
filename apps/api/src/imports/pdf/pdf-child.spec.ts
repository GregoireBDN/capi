import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { forkPdfChild, type PdfLibrary, pdfChildExecArgv } from './pdf-child'
import type { PdfChildRequest, PdfChildResponse } from './pdf-text.child'

/**
 * A hostile stand-in for pdf.js (#1026): what code running in the child,
 * after a PDF reached code execution in pdf.js, can do. It is loaded by the
 * real child entry, forked with the production flags, and answers each
 * attempt as a line of text: `allowed` or the error's code.
 */
function probeSource(outsideFile: string): string {
  return `
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { Worker } from 'node:worker_threads'

const attempt = (run) => {
  try { run(); return 'allowed' } catch (error) { return error.code ?? error.name }
}

export class PasswordException extends Error {}

export function getDocument(options) {
  const outcomes = {
    environ: attempt(() => readFileSync('/proc/' + process.ppid + '/environ')),
    outside: attempt(() => readFileSync(${JSON.stringify(outsideFile)})),
    write: attempt(() => writeFileSync(new URL('./written', import.meta.url), 'x')),
    spawn: attempt(() => spawnSync('true')),
    worker: attempt(() => new Worker('1', { eval: true })),
    binding: attempt(() => process.binding('fs')),
    eval: attempt(() => eval('1 + 1')),
    function: attempt(() => new Function('return 1')),
    env: String(Object.keys(process.env).length),
  }
  const items = Object.entries(outcomes).map(([name, outcome]) => ({
    str: name + '=' + outcome,
    transform: [1, 0, 0, 1, 0, 0],
    width: 1,
  }))
  const page = {
    getViewport: () => ({ viewBox: [0, 0, 1, 1], width: 1, height: 1 }),
    getTextContent: async () => ({ items }),
    cleanup: () => {},
  }
  return {
    promise: Promise.resolve({ numPages: 1, getPage: async () => page }),
    destroy: async () => {},
  }
}
`
}

function readWith(library: PdfLibrary): Promise<PdfChildResponse> {
  return new Promise((resolve, reject) => {
    const child = forkPdfChild(library)
    child.once('message', (response: PdfChildResponse) => {
      child.kill('SIGKILL')
      resolve(response)
    })
    child.once('exit', (code) => reject(new Error(`child exited ${code}`)))
    child.send({
      data: new Uint8Array(),
      maxPages: 1,
      maxItems: 100,
    } satisfies PdfChildRequest)
  })
}

describe('the PDF reader child runs without rights (#1026)', () => {
  let dir: string
  let outcomes: Record<string, string>

  beforeAll(async () => {
    dir = realpathSync(mkdtempSync(join(tmpdir(), 'capi-pdf-probe-')))
    const entry = join(dir, 'probe.mjs')
    writeFileSync(entry, probeSource(join(__dirname, 'pdf-text.ts')))
    const response = await readWith({ dir, entry })
    if (!response.ok) throw new Error(`probe failed: ${response.code}`)
    outcomes = Object.fromEntries(
      response.pages[0].items.map((item) => item.text.split('=')),
    )
  }, 20_000)

  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  it("cannot read the API's environment (its secrets)", () => {
    expect(outcomes.environ).toBe('ERR_ACCESS_DENIED')
    expect(outcomes.env).toBe('0')
  })

  it("cannot read a file outside its own and the library's", () => {
    expect(outcomes.outside).toBe('ERR_ACCESS_DENIED')
  })

  it('cannot write, even in the folder it may read', () => {
    expect(outcomes.write).toBe('ERR_ACCESS_DENIED')
  })

  it('cannot start a process or a worker, nor reach the bindings', () => {
    expect(outcomes.spawn).toBe('ERR_ACCESS_DENIED')
    expect(outcomes.worker).toBe('ERR_ACCESS_DENIED')
    expect(outcomes.binding).toBe('ERR_ACCESS_DENIED')
  })

  it('cannot turn a string into code (eval, new Function)', () => {
    expect(outcomes.eval).toBe('EvalError')
    expect(outcomes.function).toBe('EvalError')
  })

  it('runs with the permission model, reading only its file and the library', () => {
    const library = { dir: '/lib/pdfjs', entry: '/lib/pdfjs/pdf.mjs' }
    const flags = pdfChildExecArgv('/app/child.js', library)
    expect(flags).toContain('--permission')
    expect(flags).toContain('--disallow-code-generation-from-strings')
    expect(flags.filter((flag) => flag.startsWith('--allow-'))).toEqual([
      '--allow-fs-read=/app/child.js',
      '--allow-fs-read=/lib/pdfjs',
    ])
  })
})
