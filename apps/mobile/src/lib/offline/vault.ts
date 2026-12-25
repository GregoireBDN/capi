import {
  aesDecryptAsync,
  aesEncryptAsync,
  AESEncryptionKey,
  AESSealedData,
} from 'expo-crypto'
import { Directory, File, Paths } from 'expo-file-system'
import * as SecureStore from 'expo-secure-store'
import { Platform } from 'react-native'
import { jsonBytes, jsonOfBytes } from './sealed-text'
import type { Vault } from './store'

/**
 * Where the phone keeps what Capi needs without a network (#1353): files
 * sealed with AES-GCM, each bound to its name, under a key that lives in the
 * Keychain only. The key is readable while the phone is unlocked and never
 * leaves it (no backup, no other device): a copy of the files alone reads
 * nothing. The browser build, for screenshots only, uses `localStorage`.
 */

const KEY = 'capi.offline-key'
const FOLDER = 'offline'
const PREFIX = 'capi.offline.'
const web = Platform.OS === 'web'

/** The sealed files by name: the app's documents, or the browser's storage. */
interface Shelf {
  get: (name: string) => Promise<string | null>
  set: (name: string, sealed: string) => Promise<void>
  remove: (name: string) => void
  names: () => string[]
}

const folder = () => new Directory(Paths.document, FOLDER)

const files: Shelf = {
  get: async (name) => {
    const file = new File(folder(), name)
    return file.exists ? file.text() : null
  },
  // Written beside, then moved over: a write cut short loses nothing.
  set: async (name, sealed) => {
    folder().create({ idempotent: true, intermediates: true })
    const fresh = new File(folder(), `${name}.new`)
    fresh.create({ overwrite: true })
    await fresh.write(sealed)
    const file = new File(folder(), name)
    if (file.exists) file.delete()
    await fresh.move(file)
  },
  remove: (name) => {
    const file = new File(folder(), name)
    if (file.exists) file.delete()
  },
  names: () =>
    folder().exists
      ? folder()
          .list()
          .map((item) => item.name)
          .filter((name) => !name.endsWith('.new'))
      : [],
}

const browser: Shelf = {
  get: (name) => Promise.resolve(localStorage.getItem(PREFIX + name)),
  set: (name, sealed) =>
    Promise.resolve(localStorage.setItem(PREFIX + name, sealed)),
  remove: (name) => localStorage.removeItem(PREFIX + name),
  names: () =>
    Object.keys(localStorage)
      .filter((name) => name.startsWith(PREFIX))
      .map((name) => name.slice(PREFIX.length)),
}

const keychain = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
}
const readKey = () =>
  web
    ? Promise.resolve(localStorage.getItem(KEY))
    : SecureStore.getItemAsync(KEY, keychain)
const writeKey = (encoded: string) =>
  web
    ? Promise.resolve(localStorage.setItem(KEY, encoded))
    : SecureStore.setItemAsync(KEY, encoded, keychain)
const deleteKey = () =>
  web
    ? Promise.resolve(localStorage.removeItem(KEY))
    : SecureStore.deleteItemAsync(KEY, keychain)

export function createVault(): Vault {
  const shelf = web ? browser : files
  // Held once read: an answer may come just after the screen goes dark.
  let held: Promise<AESEncryptionKey | null> | null = null

  /** The key, made on the first write; null when there is none to read with. */
  function key(make: boolean): Promise<AESEncryptionKey | null> {
    held ??= (async () => {
      const encoded = await readKey()
      if (encoded) return AESEncryptionKey.import(encoded, 'base64')
      if (!make) return null
      const fresh = await AESEncryptionKey.generate()
      await writeKey(await fresh.encoded('base64'))
      return fresh
    })()
    return held.then(
      (found) => {
        if (!found) held = null
        return found
      },
      (error: unknown) => {
        // A locked phone: asked again the next time.
        held = null
        throw error
      },
    )
  }

  return {
    async read(name) {
      const sealed = await shelf.get(name)
      if (!sealed) return null
      try {
        const own = await key(false)
        if (!own) return null
        const bytes = await aesDecryptAsync(
          AESSealedData.fromCombined(sealed),
          own,
          { additionalData: jsonBytes(JSON.stringify(name)) },
        )
        return jsonOfBytes(bytes)
      } catch {
        // Another key's, or cut short: as good as nothing.
        return null
      }
    },
    async write(name, json) {
      const own = await key(true)
      if (!own) throw new Error('No key')
      const sealed = await aesEncryptAsync(jsonBytes(json), own, {
        additionalData: jsonBytes(JSON.stringify(name)),
      })
      await shelf.set(name, await sealed.combined('base64'))
    },
    async remove(name) {
      shelf.remove(name)
      if (shelf.names().length > 0) return
      // Nothing left to read: the key goes too.
      held = null
      await deleteKey()
    },
    names: () => shelf.names(),
  }
}
