import type { Leftover } from '@capi/shared/offline-leftovers'
import { webcrypto } from 'node:crypto'
import { beforeEach, expect, it, vi } from 'vitest'
import { flushLeftovers } from './offline-leftovers'

/** What an older Capi left on a phone (#1624). Synthetic data. */

const phone = vi.hoisted(() => ({
  files: new Map<string, string>(),
  keychain: new Map<string, string>(),
  toast: vi.fn(),
  ask: vi.fn(),
}))

vi.mock('#/api', () => ({}))
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }))
vi.mock('#/ui/Toast', () => ({ toast: phone.toast }))
vi.mock('#/lib/ask', () => ({ ask: phone.ask }))
vi.mock('#/lib/queries', () => ({ dataOf: vi.fn(), refreshAll: vi.fn() }))
vi.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1,
  getItemAsync: async (key: string) => phone.keychain.get(key) ?? null,
  deleteItemAsync: async (key: string) => void phone.keychain.delete(key),
}))
vi.mock('expo-file-system', () => ({
  Paths: { document: '' },
  Directory: class {
    get exists() {
      return phone.files.size > 0
    }
    list = () => [...phone.files.keys()]
    delete = () => phone.files.clear()
  },
  File: class {
    constructor(
      _folder: unknown,
      readonly name: string,
    ) {}
    get exists() {
      return phone.files.has(this.name)
    }
    text = async () => phone.files.get(this.name)
    create = () => void phone.files.set(this.name, '')
    write = async (text: string) => void phone.files.set(this.name, text)
    delete = () => void phone.files.delete(this.name)
    move = async (to: { name: string }) => {
      phone.files.set(to.name, phone.files.get(this.name)!)
      phone.files.delete(this.name)
    }
  },
}))
// The same sealed format as expo-crypto: iv, text and tag, in base64.
vi.mock('expo-crypto', () => {
  const algorithm = (iv: Uint8Array, bound: Uint8Array) => ({
    name: 'AES-GCM',
    iv,
    additionalData: bound,
  })
  return {
    AESEncryptionKey: {
      import: (encoded: string) =>
        webcrypto.subtle.importKey(
          'raw',
          Buffer.from(encoded, 'base64'),
          'AES-GCM',
          false,
          ['encrypt', 'decrypt'],
        ),
    },
    AESSealedData: {
      fromCombined: (sealed: string) => Buffer.from(sealed, 'base64'),
    },
    aesEncryptAsync: async (
      clear: Uint8Array,
      key: webcrypto.CryptoKey,
      { additionalData }: { additionalData: Uint8Array },
    ) => {
      const iv = webcrypto.getRandomValues(new Uint8Array(12))
      const data = await webcrypto.subtle.encrypt(
        algorithm(iv, additionalData),
        key,
        clear,
      )
      return {
        combined: async () =>
          Buffer.concat([iv, Buffer.from(data)]).toString('base64'),
      }
    },
    aesDecryptAsync: async (
      sealed: Buffer,
      key: webcrypto.CryptoKey,
      { additionalData }: { additionalData: Uint8Array },
    ) =>
      new Uint8Array(
        await webcrypto.subtle.decrypt(
          algorithm(sealed.subarray(0, 12), additionalData),
          key,
          sealed.subarray(12),
        ),
      ),
  }
})

const value: Omit<Leftover, 'id'> = {
  fields: {
    amountCents: 1250,
    kind: 'expense',
    direction: 'out',
    categoryId: 'category',
    bookingDate: '2026-12-23',
    label: 'Crêperie fictive',
    accountId: 'account',
    isOneOff: false,
    note: null,
  },
  addedAt: 1,
  edits: 0,
  sentAt: null,
  removed: false,
}

/** The files as the old Capi wrote them. */
async function oldPhone(userId: string, ids: string[]) {
  const { AESEncryptionKey, aesEncryptAsync } = await import('expo-crypto')
  const encoded = Buffer.alloc(32, 7).toString('base64')
  phone.keychain.set('capi.offline-key', encoded)
  phone.keychain.set('capi.offline-user', userId)
  const name = `queue.${userId}`
  const entries = Object.fromEntries(
    ids.map((id, at) => [
      id,
      { version: 1, value: { ...value, addedAt: at + 1 } },
    ]),
  )
  // Escaped, as the old Capi wrote every character past ASCII.
  const json = JSON.stringify(entries).replaceAll('ê', '\\u00ea')
  const sealed = await aesEncryptAsync(
    new Uint8Array(Buffer.from(json)),
    await AESEncryptionKey.import(encoded, 'base64'),
    { additionalData: new Uint8Array(Buffer.from(JSON.stringify(name))) },
  )
  phone.files.set(name, await sealed.combined('base64'))
  phone.files.set('kept', 'figures')
}

class Refused extends Error {}
const server = () => ({
  me: () => Promise.resolve('me'),
  send: vi.fn(({ id }: Leftover) => Promise.resolve({ id, created: true })),
  update: () => Promise.resolve(),
  remove: () => Promise.resolve(),
  statusOf: (error: unknown) => (error instanceof Refused ? 400 : null),
})

beforeEach(() => {
  phone.files.clear()
  phone.keychain.clear()
  vi.clearAllMocks()
})

it('does nothing on a phone that kept nothing', async () => {
  const api = server()
  await flushLeftovers('me', api)
  expect(api.send).not.toHaveBeenCalled()
  expect(phone.toast).not.toHaveBeenCalled()
})

it('sends what waits, says so, then deletes the files and their key', async () => {
  await oldPhone('me', ['entry-1', 'entry-2'])
  const api = server()
  await flushLeftovers('me', api)
  expect(api.send).toHaveBeenCalledWith({ ...value, id: 'entry-1' })
  expect(phone.toast).toHaveBeenCalledTimes(1)
  expect(phone.files.size).toBe(0)
  expect(phone.keychain.size).toBe(0)
})

it('without a network, keeps the entries but no figure', async () => {
  await oldPhone('me', ['entry-1', 'entry-2'])
  const api = server()
  api.send.mockResolvedValueOnce({ id: 'entry-1', created: true })
  api.send.mockRejectedValue(new Error('no answer'))
  await flushLeftovers('me', api)
  expect([...phone.files.keys()]).toEqual(['queue.me'])

  // The next opening sends only the one that was left.
  const again = server()
  await flushLeftovers('me', again)
  expect(again.send.mock.calls.map(([{ id }]) => id)).toEqual(['entry-2'])
  expect(phone.files.size).toBe(0)
})

it('keeps a refused entry until the user has read it', async () => {
  await oldPhone('me', ['entry-1'])
  const api = server()
  api.send.mockRejectedValue(new Refused())
  await flushLeftovers('me', api)
  expect([...phone.files.keys()]).toEqual(['queue.me'])
  const question = phone.ask.mock.calls[0]?.[0] as { run: () => void }
  question.run()
  await vi.waitFor(() => expect(phone.keychain.size).toBe(0))
  expect(phone.files.size).toBe(0)
})

it('leaves what another user noted for when they sign in', async () => {
  await oldPhone('other', ['entry-1'])
  const api = server()
  await flushLeftovers('me', api)
  expect(api.send).not.toHaveBeenCalled()
  expect([...phone.files.keys()]).toEqual(['queue.other'])
  expect(phone.keychain.has('capi.offline-key')).toBe(true)
})
