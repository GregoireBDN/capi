import {
  addedText,
  refusedWords,
  sendLeftovers,
} from '@capi/shared/offline-leftovers'
import type { Leftover, LeftoverApi } from '@capi/shared/offline-leftovers'
import {
  aesDecryptAsync,
  aesEncryptAsync,
  AESEncryptionKey,
  AESSealedData,
} from 'expo-crypto'
import { Directory, File, Paths } from 'expo-file-system'
import * as SecureStore from 'expo-secure-store'
import { useEffect } from 'react'
import { Platform } from 'react-native'
import {
  authControllerMe,
  captureControllerSendOffline,
  transactionsControllerRemoveManual,
  transactionsControllerUpdateManual,
} from '#/api'
import { ask } from '#/lib/ask'
import { dataOf, refreshAll } from '#/lib/queries'
import { refusal } from '#/lib/refusal'
import { toast } from '#/ui/Toast'

/**
 * What an older Capi kept on this phone to work without a network (#1353),
 * read one last time (#1624): the entries still to send, then the files and
 * their key are deleted. Gone in the release after (#1625).
 */

const FOLDER = 'offline'
/** The names and figures it showed. */
const KEPT = 'kept'
/** Opens the files; and whose figures were kept. Both in the Keychain. */
const KEY = 'capi.offline-key'
const USER = 'capi.offline-user'
const keychain = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
}

/** A user's entries by id, in one sealed file bound to its name. */
type Entries = Record<string, { version: number; value: Omit<Leftover, 'id'> }>

const folder = () => new Directory(Paths.document, FOLDER)
const fileOf = (userId: string) => `queue.${userId.replace(/[^\w-]/g, '_')}`

/**
 * JSON as bytes and back, without the engine's own decoder (some iPhones
 * have none): every character past ASCII is written as its JSON escape.
 */
const bytesOf = (json: string) =>
  Uint8Array.from(
    json.replace(
      /[\u0080-\uffff]/g,
      (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`,
    ),
    (char) => char.charCodeAt(0),
  )
const jsonOf = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')

async function readKey(): Promise<AESEncryptionKey | null> {
  const encoded = await SecureStore.getItemAsync(KEY, keychain)
  return encoded ? AESEncryptionKey.import(encoded, 'base64') : null
}

async function readEntries(name: string): Promise<Entries> {
  const file = new File(folder(), name)
  const key = file.exists ? await readKey() : null
  if (!key) return {}
  const sealed = await file.text()
  try {
    const bytes = await aesDecryptAsync(
      AESSealedData.fromCombined(sealed),
      key,
      { additionalData: bytesOf(JSON.stringify(name)) },
    )
    return JSON.parse(jsonOf(bytes)) as Entries
  } catch {
    // Cut short, or another key's: nobody can read it any more.
    return {}
  }
}

/** Written beside, then moved over: a write cut short loses nothing. */
async function writeEntries(name: string, entries: Entries) {
  const key = await readKey()
  if (!key) return
  const sealed = await aesEncryptAsync(bytesOf(JSON.stringify(entries)), key, {
    additionalData: bytesOf(JSON.stringify(name)),
  })
  const fresh = new File(folder(), `${name}.new`)
  fresh.create({ overwrite: true })
  await fresh.write(await sealed.combined('base64'))
  const file = new File(folder(), name)
  if (file.exists) file.delete()
  await fresh.move(file)
}

/**
 * Erases the entries `done` of a user, and the figures. The folder and its
 * key go with the last entry: another user's waits for them to sign in.
 */
async function erase(name: string, entries: Entries, done: readonly string[]) {
  const left = Object.entries(entries).filter(([id]) => !done.includes(id))
  const file = new File(folder(), name)
  if (left.length === 0) {
    if (file.exists) file.delete()
  } else if (done.length > 0) {
    await writeEntries(name, Object.fromEntries(left))
  }
  const kept = new File(folder(), KEPT)
  if (kept.exists) kept.delete()
  await SecureStore.deleteItemAsync(USER)
  if (folder().list().length > 0) return
  folder().delete()
  await SecureStore.deleteItemAsync(KEY, keychain)
}

const api: LeftoverApi = {
  me: async () => (await dataOf(authControllerMe<true>())).id,
  send: ({ id, fields }) =>
    dataOf(
      captureControllerSendOffline<true>({ body: { ...fields, key: id } }),
    ),
  update: (id, body) =>
    dataOf(transactionsControllerUpdateManual<true>({ path: { id }, body })),
  remove: (id) => transactionsControllerRemoveManual<true>({ path: { id } }),
  statusOf: (error) => refusal(error)?.status ?? null,
}

/** Sends what `userId` noted without a network, then erases what was kept. */
export async function flushLeftovers(
  userId: string,
  through: LeftoverApi = api,
) {
  if (!folder().exists) return
  const name = fileOf(userId)
  const entries = await readEntries(name)
  const { done, added, refused } = await sendLeftovers(
    userId,
    Object.entries(entries).map(([id, { value }]) => ({ ...value, id })),
    through,
  )
  await erase(name, entries, done)
  if (added > 0) {
    toast({ text: addedText(added) })
    void refreshAll()
  }
  if (refused.length === 0) return
  const read = [...done, ...refused.map(({ id }) => id)]
  ask({
    ...refusedWords(refused),
    cancel: 'Plus tard',
    run: () => void erase(name, entries, read).catch(() => undefined),
  })
}

/**
 * Once, at the opening. What Capi refuses is named, and stays until the user
 * has read it. The browser build, for screenshots only, kept nothing real.
 */
export function useOfflineLeftovers(userId: string) {
  useEffect(() => {
    if (Platform.OS === 'web' || userId === '') return
    // The phone's files could not be read: again at the next opening.
    flushLeftovers(userId).catch(() => undefined)
  }, [userId])
}
