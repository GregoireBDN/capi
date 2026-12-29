import { beforeEach, expect, it, vi } from 'vitest'
import {
  addGathered,
  cameAt,
  dropAllGathered,
  dropGathered,
  filesCame,
  findGathered,
  forgetRead,
  gatherFiles,
  keyOf,
  takeGathered,
  useGathered,
} from './shared-files'

/** The phone's files, by address. Synthetic names. */
const phone = vi.hoisted(() => ({
  files: new Map<string, number>(),
  stuck: new Set<string>(),
}))

vi.mock('expo-document-picker', () => ({}))
// Read outside a component: the store's value now.
vi.mock('react', () => ({
  useSyncExternalStore: (_: unknown, value: () => unknown) => value(),
}))
vi.mock('expo-file-system', () => {
  const join = (parts: (string | { uri: string })[]) =>
    parts.map((part) => (typeof part === 'string' ? part : part.uri)).join('/')
  class File {
    uri: string
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = join(parts)
    }
    get name() {
      return this.uri.slice(this.uri.lastIndexOf('/') + 1)
    }
    get size() {
      return phone.files.get(this.uri)
    }
    get parentDirectory() {
      return new Directory(this.uri.slice(0, this.uri.lastIndexOf('/')))
    }
    move = async (to: File) => {
      if (phone.stuck.has(this.name)) throw new Error('locked')
      phone.files.set(to.uri, this.size!)
      phone.files.delete(this.uri)
      this.uri = to.uri
    }
  }
  class Directory {
    uri: string
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = join(parts)
    }
    get name() {
      return this.uri.slice(this.uri.lastIndexOf('/') + 1)
    }
    private inside = () =>
      [...phone.files.keys()].filter((uri) => uri.startsWith(`${this.uri}/`))
    get exists() {
      return this.inside().length > 0
    }
    list = () => {
      const names = this.inside().map(
        (uri) => uri.slice(this.uri.length + 1).split('/')[0],
      )
      return [...new Set(names)].map((name) =>
        phone.files.has(`${this.uri}/${name}`)
          ? new File(this, name)
          : new Directory(this, name),
      )
    }
    create = () => undefined
    delete = () => this.inside().forEach((uri) => phone.files.delete(uri))
  }
  return { File, Directory, Paths: { document: 'docs', cache: 'cache' } }
})

const share = async (...files: [string, number][]) => {
  for (const [name, size] of files) phone.files.set(`docs/Inbox/${name}`, size)
  return gatherFiles('moi')
}
const names = () => useGathered().map(({ name }) => name)

beforeEach(() => {
  phone.files.clear()
  phone.stuck.clear()
  findGathered('moi')
})

it('nothing shared: nothing came', async () => {
  expect(filesCame()).toBe(false)
  expect(await gatherFiles('moi')).toBe(0)
  expect(names()).toEqual([])
})

it('a second one shared joins the first, out of the folder iCloud keeps', async () => {
  await share(['octobre.PDF', 2800])
  await share(['novembre.csv', 90])
  expect(useGathered()).toMatchObject([
    { name: 'octobre.PDF', type: 'application/pdf', size: 2800 },
    { name: 'novembre.csv', type: 'text/csv', size: 90 },
  ])
  expect(filesCame()).toBe(false)
  for (const { uri } of useGathered())
    expect(uri).toMatch(/^cache\/partages\/moi\//)
})

it('they are still there when the iPhone closed Capi in between', async () => {
  await share(['b.pdf', 1])
  await share(['a.pdf', 1])
  findGathered('moi')
  expect(names()).toEqual(['b.pdf', 'a.pdf'])
})

it('nobody else who signs in on the phone sees them', async () => {
  await share(['a.pdf', 1])
  findGathered('autre')
  expect(names()).toEqual([])
  findGathered('moi')
  expect(names()).toEqual(['a.pdf'])
})

it('the same file shared twice is there once, two of one name both', async () => {
  await share(['releve.pdf', 1])
  await share(['releve.pdf', 1])
  expect(names()).toEqual(['releve.pdf'])
  expect(phone.files.size).toBe(1)
  await share(['releve.pdf', 2])
  expect(names()).toEqual(['releve.pdf', 'releve.pdf'])
})

it('one taken off leaves the phone, the others stay', async () => {
  await share(['a.pdf', 1], ['b.pdf', 1])
  dropGathered(useGathered()[0])
  expect(names()).toEqual(['b.pdf'])
  expect(phone.files.size).toBe(1)
})

it('a file that cannot be moved waits, the others are gathered', async () => {
  phone.stuck.add('a.pdf')
  expect(await share(['a.pdf', 1], ['b.pdf', 1])).toBe(1)
  expect(names()).toEqual(['b.pdf'])
  expect(filesCame()).toBe(true)
})

it('those chosen in the phone’s files join them', async () => {
  await share(['a.pdf', 1])
  phone.files.set('cache/choix/4F2A.csv', 2)
  await addGathered('moi', [
    // The iPhone's picker hands over a copy named by a number.
    { uri: 'cache/choix/4F2A.csv', name: 'b.csv', type: 'text/csv', size: 2 },
  ])
  expect(names()).toEqual(['a.pdf', 'b.csv'])
  findGathered('moi')
  expect(names()).toEqual(['a.pdf', 'b.csv'])
})

it('cancelled, none is left on the phone', async () => {
  await share(['a.pdf', 1], ['b.pdf', 1])
  dropAllGathered()
  expect(names()).toEqual([])
  expect(phone.files.size).toBe(0)
})

it('one read is no longer gathered, and forgotten at the next opening', async () => {
  await share(['a.pdf', 1], ['b.pdf', 1])
  const taken = await takeGathered(useGathered()[0])
  expect(taken).toMatchObject({ name: 'a.pdf', size: 1 })
  expect(names()).toEqual(['b.pdf'])
  expect(phone.files.has(taken.uri)).toBe(true)
  forgetRead()
  findGathered('moi')
  expect(names()).toEqual(['b.pdf'])
  expect(phone.files.size).toBe(1)
  expect(() => forgetRead()).not.toThrow()
})

it('each has a key and the instant it came, whatever the address before', async () => {
  const before = Date.now()
  await share(['a.pdf', 1], ['b.pdf', 1])
  const [a, b] = useGathered()
  expect(keyOf(a)).not.toBe(keyOf(b))
  expect(keyOf({ ...a, uri: `autre/dossier/${keyOf(a)}/a.pdf` })).toBe(keyOf(a))
  expect(cameAt(a).getTime()).toBeGreaterThanOrEqual(before)
})
