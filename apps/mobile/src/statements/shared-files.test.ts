import { beforeEach, expect, it, vi } from 'vitest'
import { filesWait, forgetTaken, takeFiles } from './shared-files'

/** The phone's files, by address. Synthetic names. */
const phone = vi.hoisted(() => ({
  files: new Map<string, number>(),
  stuck: new Set<string>(),
}))

vi.mock('expo-document-picker', () => ({}))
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
    private inside = () =>
      [...phone.files.keys()].filter((uri) => uri.startsWith(`${this.uri}/`))
    get exists() {
      return this.inside().length > 0
    }
    list = () => this.inside().map((uri) => new File(uri))
    create = () => undefined
    delete = () => this.inside().forEach((uri) => phone.files.delete(uri))
  }
  return { File, Directory, Paths: { document: 'docs', cache: 'cache' } }
})

beforeEach(() => {
  phone.files.clear()
  phone.stuck.clear()
})

it('nothing shared: nothing waits', async () => {
  expect(filesWait()).toBe(false)
  expect(await takeFiles()).toEqual([])
})

it('takes every file shared, by name, out of the folder iCloud keeps', async () => {
  phone.files.set('docs/Inbox/releve-novembre.PDF', 2800)
  phone.files.set('docs/Inbox/export.csv', 90)
  expect(filesWait()).toBe(true)
  const files = await takeFiles()
  expect(files).toMatchObject([
    { name: 'export.csv', type: 'text/csv', size: 90 },
    { name: 'releve-novembre.PDF', type: 'application/pdf', size: 2800 },
  ])
  expect(filesWait()).toBe(false)
  for (const { uri, name } of files) {
    expect(uri).toMatch(/^cache\/partages\//)
    expect(uri.endsWith(`/${name}`)).toBe(true)
    expect(phone.files.has(uri)).toBe(true)
  }
})

it('two files of the same name, shared one after the other, are both kept', async () => {
  phone.files.set('docs/Inbox/releve.pdf', 1)
  const [first] = await takeFiles()
  phone.files.set('docs/Inbox/releve.pdf', 2)
  const [second] = await takeFiles()
  expect(first.uri).not.toBe(second.uri)
  expect(phone.files.size).toBe(2)
})

it('a file that cannot be moved waits, the others are read', async () => {
  phone.files.set('docs/Inbox/a.pdf', 1)
  phone.files.set('docs/Inbox/b.pdf', 1)
  phone.stuck.add('a.pdf')
  expect((await takeFiles()).map(({ name }) => name)).toEqual(['b.pdf'])
  expect(filesWait()).toBe(true)
})

it('forgets what was read before, never what waits', async () => {
  phone.files.set('docs/Inbox/a.pdf', 1)
  await takeFiles()
  phone.files.set('docs/Inbox/b.pdf', 1)
  forgetTaken()
  expect([...phone.files.keys()]).toEqual(['docs/Inbox/b.pdf'])
  expect(() => forgetTaken()).not.toThrow()
})
