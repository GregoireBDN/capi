import { type ChildProcess, fork } from 'node:child_process'
import { existsSync, realpathSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

/**
 * Starts the process that runs pdf.js for one PDF (#820), without rights
 * (#1026). A PDF that reached code execution in pdf.js (CVE-2024-4367 did)
 * gets nothing from the API:
 *
 * - no environment (`env: {}`), so none of the API's secrets;
 * - Node's permission model (`--permission`): it may read its own file and
 *   pdf.js's package only. Not `/proc/<api>/environ`, not the API's code or
 *   `.env`, not the documents. No write, no child process, no worker, no
 *   addon, no inspector, no `process.binding`;
 * - no code from strings (`--disallow-code-generation-from-strings`): `eval`
 *   and `new Function` throw, so PDF data never becomes code
 *   (CVE-2024-4367's way in; pdf.js 6 dropped its `isEvalSupported` path);
 * - a heap cap, and the API's watchdog and timeout (`pdf-text.ts`).
 *
 * Outbound network is not covered by Node 22's permission model: it stays
 * the container's rules.
 */

/** The child's V8 heap, under its memory limit (the rest is buffers). */
const CHILD_HEAP_MB = 160

/** The library the child loads: pdf.js, or a stand-in in the specs. */
export interface PdfLibrary {
  /** The folder the child may read (the package, its fonts and maps). */
  dir: string
  /** The module the child imports, an absolute path inside `dir`. */
  entry: string
}

const resolveFromHere = createRequire(join(__dirname, 'pdf-child.ts'))

/** pdf.js's legacy build (Node), by its real path (pnpm links it). */
function pdfjs(): PdfLibrary {
  const dir = dirname(
    realpathSync(resolveFromHere.resolve('pdfjs-dist/package.json')),
  )
  return { dir, entry: join(dir, 'legacy', 'build', 'pdf.mjs') }
}

/** The child's file: swc's output in the image, the source in the specs. */
function childModule(): string {
  const built = join(__dirname, 'pdf-text.child.js')
  return realpathSync(
    existsSync(built) ? built : join(__dirname, 'pdf-text.child.ts'),
  )
}

/** The flags the child runs with: what it may do, and nothing else. */
export function pdfChildExecArgv(
  childFile: string,
  library: PdfLibrary,
): string[] {
  return [
    '--permission',
    `--allow-fs-read=${childFile}`,
    `--allow-fs-read=${library.dir}`,
    '--disallow-code-generation-from-strings',
    `--max-old-space-size=${CHILD_HEAP_MB}`,
  ]
}

/**
 * Forks the child, on the IPC channel only (stdout and stderr closed). The
 * library's entry is its only argument.
 */
export function forkPdfChild(library: PdfLibrary = pdfjs()): ChildProcess {
  const childFile = childModule()
  const child = fork(childFile, [library.entry], {
    execArgv: pdfChildExecArgv(childFile, library),
    env: {},
    serialization: 'advanced',
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
  })
  volunteerForOomKiller(child.pid)
  return child
}

/**
 * First in line when the container runs out of memory: the kernel kills the
 * child, not the API. The API writes it, the child may not write anything;
 * raising a score of one's own user's process needs no privilege, and a
 * read-only `/proc` only loses this backstop.
 */
function volunteerForOomKiller(pid: number | undefined): void {
  if (pid === undefined) return
  try {
    writeFileSync(`/proc/${pid}/oom_score_adj`, '1000')
  } catch {
    // Not Linux, or /proc read-only: the watchdog and the heap limit remain.
  }
}
