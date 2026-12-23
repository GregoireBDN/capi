import type { MoneyDirection, TransactionKind } from '#/api/types.gen'
import { change, insert, readAll, removeUnchanged, wipe } from './store'

/**
 * The expenses and income noted while the server could not be reached
 * (#1294), of the user signed in on this page. They leave the phone only once
 * the API answered (`send.ts`), and count in no total until then.
 */

/** What an entry holds: the fields of `POST /api/transactions/manual`. */
export interface PendingFields {
  amountCents: number
  kind: TransactionKind
  direction: MoneyDirection
  categoryId: string | null
  bookingDate: string
  label: string | null
  accountId: string
  isOneOff: boolean
  note: string | null
}

/** Why the API refused an entry: it stays, to correct or remove. */
export interface Refusal {
  status: number
  message: string | null
}

export interface PendingValue {
  fields: PendingFields
  addedAt: number
  /** How many times the user changed it. */
  edits: number
  /**
   * `edits` when it was first sent, null if it never left the phone. Its
   * answer may have been lost: the server can already hold it.
   */
  sentAt: number | null
  /** Removed by the user, but the server may hold it: to delete there. */
  removed: boolean
  refusal: Refusal | null
}

export interface PendingEntry extends PendingValue {
  id: string
  version: number
}

let owner: string | null = null
const listeners = new Set<() => void>()
const channel =
  typeof BroadcastChannel === 'undefined'
    ? null
    : new BroadcastChannel('capi-offline')
if (channel) channel.onmessage = () => listeners.forEach((run) => run())

/** Calls `listener` when an entry changes, in this tab or another. */
export function onQueueChanged(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function changed() {
  listeners.forEach((run) => run())
  channel?.postMessage('changed')
}

/** The signed-in user, whose entries this page keeps and sends. */
export function setQueueOwner(userId: string | null): void {
  owner = userId
}

export function queueOwner(): string | null {
  return owner
}

function requireOwner(): string {
  if (!owner) throw new Error('No signed-in user')
  return owner
}

const patch = async (
  userId: string,
  id: string,
  next: (value: PendingValue) => PendingValue,
) => {
  const entry = await change<PendingValue>(userId, id, next)
  changed()
  return entry && { ...entry.value, id, version: entry.version }
}

/** Every entry of `userId`, the removed ones included, oldest first. */
export async function readQueue(userId: string): Promise<PendingEntry[]> {
  const entries = await readAll<PendingValue>(userId)
  return entries
    .map(({ id, version, value }) => ({ ...value, id, version }))
    .sort((a, b) => a.addedAt - b.addedAt)
}

/** The entries shown: those the user did not remove. */
export async function pendingEntries(userId: string): Promise<PendingEntry[]> {
  return (await readQueue(userId)).filter((entry) => !entry.removed)
}

/** A new key for an addition: the API writes one row per key. */
export function newEntryKey(): string {
  return crypto.randomUUID()
}

/**
 * Keeps an entry on this phone. `sent`: it was sent under `key` and no answer
 * came back.
 */
export async function keepEntry(
  key: string,
  fields: PendingFields,
  { sent }: { sent: boolean },
): Promise<void> {
  const value: PendingValue = {
    fields,
    addedAt: Date.now(),
    edits: 0,
    sentAt: sent ? 0 : null,
    removed: false,
    refusal: null,
  }
  await insert(requireOwner(), key, value)
  changed()
  // Asks the browser not to evict it; a refusal changes nothing.
  if ('storage' in navigator) {
    void navigator.storage.persist().catch(() => false)
  }
}

/** The user's correction of an entry: it is sent again. */
export async function editEntry(id: string, fields: PendingFields) {
  const entry = await patch(requireOwner(), id, (value) => ({
    ...value,
    fields,
    edits: value.edits + 1,
    refusal: null,
  }))
  if (!entry) throw new EntryGoneError()
}

/** The entry was sent while the user was correcting it. */
export class EntryGoneError extends Error {
  override name = 'EntryGoneError'
}

/**
 * Removes an entry. One that may have reached the server stays, hidden, until
 * it is deleted there too.
 */
export async function removeEntry(id: string): Promise<void> {
  const entry = await patch(requireOwner(), id, (value) => ({
    ...value,
    removed: true,
    refusal: null,
  }))
  if (entry && entry.sentAt === null) await dropEntry(entry)
}

/** Written before sending: from now on the server may hold the entry. */
export function markSent(userId: string, id: string) {
  return patch(userId, id, (value) => ({
    ...value,
    sentAt: value.sentAt ?? value.edits,
  }))
}

export function markRefused(userId: string, id: string, refusal: Refusal) {
  return patch(userId, id, (value) => ({ ...value, refusal }))
}

/** Forgets an entry the server answered for, unless it changed meanwhile. */
export async function dropEntry(
  entry: Pick<PendingEntry, 'id' | 'version'>,
): Promise<boolean> {
  const dropped = await removeUnchanged(entry.id, entry.version)
  changed()
  return dropped
}

/** On signing out: nothing of the user stays on this phone. */
export async function wipeQueue(): Promise<void> {
  if (!owner) return
  await wipe(owner)
  changed()
}

/**
 * Asked before signing out: false when the user would rather keep what
 * waits. The signed-in layout sets the question (`OfflineSender`).
 */
let leaving: (() => Promise<boolean>) | null = null
export function setLeavingQuestion(ask: (() => Promise<boolean>) | null) {
  leaving = ask
}
export function mayLeave(): Promise<boolean> {
  return leaving ? leaving() : Promise.resolve(true)
}
