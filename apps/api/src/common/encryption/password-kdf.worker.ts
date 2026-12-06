/**
 * The thread that runs Argon2id for `passwordKey` (#863): the hash is pure
 * JavaScript (`@noble/hashes`) and takes a few hundred milliseconds of CPU,
 * so it never runs on the API's main thread, where it held every other
 * request behind each sign-in.
 *
 * Self-contained on purpose: it imports `@noble/hashes` and Node only, so
 * Node runs it as is in the specs (its types are stripped) and swc's output
 * in the image. It never logs: a password and its key only cross the
 * message channel.
 */
import { argon2id } from '@noble/hashes/argon2'
import { parentPort } from 'node:worker_threads'

/** What the API sends: one derivation, numbered so its answer finds it. */
export interface PasswordKdfRequest {
  id: number
  password: Uint8Array
  salt: Uint8Array
  m: number
  t: number
  p: number
  dkLen: number
}

/** The derived key, or a failure that says nothing of the input. */
export type PasswordKdfResponse =
  | { id: number; key: Uint8Array }
  | { id: number; error: true }

parentPort?.on('message', (request: PasswordKdfRequest) => {
  let response: PasswordKdfResponse
  try {
    const key = argon2id(request.password, request.salt, {
      m: request.m,
      t: request.t,
      p: request.p,
      dkLen: request.dkLen,
    })
    response = { id: request.id, key }
  } catch {
    response = { id: request.id, error: true }
  }
  request.password.fill(0)
  parentPort?.postMessage(response)
})
