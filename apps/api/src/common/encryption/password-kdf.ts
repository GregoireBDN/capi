import { HttpException, HttpStatus } from '@nestjs/common'
import { existsSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { join } from 'node:path'
import { Worker } from 'node:worker_threads'
import type {
  PasswordKdfRequest,
  PasswordKdfResponse,
} from './password-kdf.worker'

/**
 * Argon2id off the API's main thread (#863). Every password sign-in, key
 * change and invitation accept derives a key with Argon2id
 * (`passwordKey`, #745): a few hundred milliseconds of CPU in pure
 * JavaScript. On the main thread it held every other request behind it
 * (`/api/health` 1.2 s behind one sign-in, 5.6 s behind six). Here it runs
 * in a small pool of worker threads, so a sign-in costs its own CPU time,
 * not everyone's, and sign-ins run side by side up to the CPUs.
 *
 * The workers start on the first derivation and stay (they hold no secret
 * between two derivations); one that fails is replaced. Past
 * `PASSWORD_KDF_MAX_WAITING` derivations waiting, the next is refused with
 * a 429, so a burst of sign-ins can't pile up without bound.
 */

/** Worker threads at most: one per CPU, up to 4 (19 MiB each while busy). */
export const PASSWORD_KDF_WORKERS = Math.max(
  1,
  Math.min(4, availableParallelism()),
)

/** Derivations waiting for a worker at most: past it, a 429. */
export const PASSWORD_KDF_MAX_WAITING = 32

/** Too many derivations at once: a 429, try again in a moment. */
export class PasswordKdfBusyError extends HttpException {
  constructor() {
    super(
      'Too many sign-ins at once; try again in a moment',
      HttpStatus.TOO_MANY_REQUESTS,
    )
  }
}

export interface Argon2idParams {
  m: number
  t: number
  p: number
  dkLen: number
}

interface Job {
  request: PasswordKdfRequest
  resolve: (key: Buffer) => void
  reject: (error: Error) => void
}

interface Slot {
  worker: Worker
  job: Job | null
}

const slots: Slot[] = []
const waiting: Job[] = []
let nextId = 1

/** The worker's file: swc's output in the image, the source in the specs. */
function workerModule(): { file: string; source: boolean } {
  const built = join(__dirname, 'password-kdf.worker.js')
  return existsSync(built)
    ? { file: built, source: false }
    : { file: join(__dirname, 'password-kdf.worker.ts'), source: true }
}

function startWorker(): Slot {
  const { file, source } = workerModule()
  const worker = new Worker(file, {
    // The source has no package type: Node reads it as a module, and says
    // so once per worker unless told not to.
    execArgv: source
      ? [...process.execArgv, '--disable-warning=MODULE_TYPELESS_PACKAGE_JSON']
      : undefined,
    // None of the API's secrets: the worker needs no environment.
    env: {},
    stdout: true,
    stderr: true,
  })
  const slot: Slot = { worker, job: null }
  // An idle pool never keeps the process alive (scripts, specs).
  worker.unref()
  worker.on('message', (response: PasswordKdfResponse) => {
    const job = slot.job
    if (!job || job.request.id !== response.id) return
    slot.job = null
    worker.unref()
    if ('key' in response) job.resolve(Buffer.from(response.key))
    else job.reject(new Error('The password key derivation failed'))
    next(slot)
  })
  const fail = () => {
    const index = slots.indexOf(slot)
    if (index < 0) return
    slots.splice(index, 1)
    const job = slot.job
    slot.job = null
    void worker.terminate()
    job?.reject(new Error('The password key derivation failed'))
    // Whoever waits gets a fresh worker.
    const queued = waiting.shift()
    if (queued) run(addWorker(), queued)
  }
  worker.on('error', fail)
  worker.on('exit', fail)
  return slot
}

function addWorker(): Slot {
  const slot = startWorker()
  slots.push(slot)
  return slot
}

function run(slot: Slot, job: Job): void {
  slot.job = job
  // Busy: the process waits for the answer.
  slot.worker.ref()
  slot.worker.postMessage(job.request)
  // The worker has its copy: this one is not needed any more.
  job.request.password.fill(0)
}

function next(slot: Slot): void {
  const job = waiting.shift()
  if (job) run(slot, job)
}

/**
 * Argon2id of `password` with `salt`, on a worker thread. Rejects with
 * {@link PasswordKdfBusyError} when too many derivations are waiting.
 */
export function argon2idInWorker(
  password: Buffer,
  salt: Buffer,
  params: Argon2idParams,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const job: Job = {
      request: {
        id: nextId++,
        // Copies: the worker gets its own bytes, the caller keeps its own.
        password: new Uint8Array(password),
        salt: new Uint8Array(salt),
        ...params,
      },
      resolve,
      reject,
    }
    const idle = slots.find((slot) => slot.job === null)
    if (idle) return run(idle, job)
    if (slots.length < PASSWORD_KDF_WORKERS) return run(addWorker(), job)
    if (waiting.length >= PASSWORD_KDF_MAX_WAITING) {
      return reject(new PasswordKdfBusyError())
    }
    waiting.push(job)
  })
}

/** Stops every worker (specs). Derivations under way fail. */
export async function stopPasswordKdfWorkers(): Promise<void> {
  const all = slots.splice(0)
  for (const job of waiting.splice(0)) {
    job.reject(new Error('The password key derivation failed'))
  }
  await Promise.all(
    all.map(async (slot) => {
      slot.job?.reject(new Error('The password key derivation failed'))
      slot.job = null
      await slot.worker.terminate()
    }),
  )
}
