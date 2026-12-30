import { beforeEach, expect, it, vi } from 'vitest'
import {
  addGathered,
  cameAt,
  dropAllGathered,
  dropGathered,
  filesCame,
  findGathered,
  gatherFiles,
  useGathered,
} from './shared-files'
import { fileHanded, forgetHanded, handedFiles } from './handed'
import { phone } from '#/lib/phone-files.fake'
import { keyOf } from '#/lib/phone-folders'

vi.mock('expo-document-picker', () => ({}))
// Read outside a component: the store's value now.
vi.mock('react', () => ({
  useSyncExternalStore: (_: unknown, value: () => unknown) => value(),
}))
vi.mock('expo-file-system', async () =>
  (await import('#/lib/phone-files.fake')).phoneFiles(),
)

const share = async (...files: [string, number][]) => {
  for (const [name, size] of files) phone.files.set(`docs/Inbox/${name}`, size)
  return gatherFiles('moi')
}
const names = () => useGathered().map(({ name }) => name)

beforeEach(() => {
  phone.files.clear()
  phone.stuck.clear()
  phone.readOnly.clear()
  forgetHanded()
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

it('each has a key and the instant it came, whatever the address before', async () => {
  const before = Date.now()
  await share(['a.pdf', 1], ['b.pdf', 1])
  const [a, b] = useGathered()
  expect(keyOf(a)).not.toBe(keyOf(b))
  expect(keyOf({ ...a, uri: `autre/dossier/${keyOf(a)}/a.pdf` })).toBe(keyOf(a))
  expect(cameAt(a).getTime()).toBeGreaterThanOrEqual(before)
})

// iOS 26 leaves nothing in `Documents/Inbox` (#1768): only the address Capi
// is opened with says where the file is.
const TMP = 'file:///app/tmp/capi-Inbox'

it('Capi closed: the file handed waits for the session, then is gathered', async () => {
  phone.files.set(`${TMP}/octobre.pdf`, 2800)
  fileHanded(`${TMP}/octobre.pdf`)
  // Locked or signed out, nothing gathers; it is still known to have come.
  expect(filesCame()).toBe(true)
  expect(await gatherFiles('moi')).toBe(1)
  expect(names()).toEqual(['octobre.pdf'])
  expect(useGathered()[0].uri).toMatch(/^cache\/partages\/moi\//)
  expect(filesCame()).toBe(false)
  expect(handedFiles()).toEqual([])
})

it('a handed file the folder also holds is there once', async () => {
  phone.files.set('docs/Inbox/a.pdf', 1)
  fileHanded('docs/Inbox/a.pdf')
  expect(await gatherFiles('moi')).toBe(1)
  expect(names()).toEqual(['a.pdf'])
  expect(handedFiles()).toEqual([])
})

it('handed from a place Capi may only read, a copy is kept, once', async () => {
  phone.readOnly.add(TMP)
  phone.files.set(`${TMP}/a.pdf`, 1)
  fileHanded(`${TMP}/a.pdf`)
  expect(await gatherFiles('moi')).toBe(1)
  expect(filesCame()).toBe(false)
  expect(await gatherFiles('moi')).toBe(0)
  expect(names()).toEqual(['a.pdf'])
})

it('a handed name is read as written, an address that is no file is not kept', async () => {
  phone.files.set(`${TMP}/relev%C3%A9%20d'octobre.pdf`, 1)
  fileHanded(`${TMP}/relev%C3%A9%20d'octobre.pdf`)
  fileHanded('capi://import/bank')
  fileHanded(`${TMP}/parti.pdf`)
  expect(await gatherFiles('moi')).toBe(1)
  expect(names()).toEqual(["relevé d'octobre.pdf"])
  expect(handedFiles()).toEqual([])
})
