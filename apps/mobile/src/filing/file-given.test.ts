import { beforeEach, expect, it, vi } from 'vitest'
import { phone } from '#/lib/phone-files.fake'
import { eraseCopy, keyOf } from '#/lib/phone-folders'
import { queryClient } from '#/lib/queries'
import { fileGiven } from './file-given'
import { seenQuery } from './look'
import { useProgress } from './progress'
import { addGathered, findGathered, useGathered } from './shared-files'

const opened = vi.hoisted(() => vi.fn())
vi.mock('./leave', () => ({ goToFiling: opened }))
vi.mock('expo-document-picker', () => ({}))
// Read outside a component: the store's value now.
vi.mock('react', () => ({
  useSyncExternalStore: (_: unknown, value: () => unknown) => value(),
}))
vi.mock('expo-file-system', async () =>
  (await import('#/lib/phone-files.fake')).phoneFiles(),
)
vi.mock('#/lib/queries', () => {
  const held = new Map<string, unknown>()
  return {
    queryClient: {
      getQueryData: (key: unknown) => held.get(JSON.stringify(key)),
      setQueryData: (key: unknown, data: unknown) =>
        held.set(JSON.stringify(key), data),
    },
  }
})
vi.mock('#/statements/queries', () => ({ identifyFile: 0, inspectFile: 0 }))
vi.mock('#/salary/queries', () => ({ readPayslipPdf: 0 }))
vi.mock('#/lib/session-fetch', () => ({ isSignedOut: () => false }))
vi.mock('#/lib/refusal', () => ({ refusal: () => ({}) }))
vi.mock('@tanstack/react-query', () => ({
  queryOptions: (options: unknown) => options,
}))

/** A file the iPhone's picker handed over, its copy named by a number. */
function given(name: string, type = 'application/pdf', size = 2800) {
  const uri = `cache/DocumentPicker/${name.length}${size}.bin`
  phone.files.set(uri, size)
  return { key: `donne-${name}`, file: { uri, name, type, size } }
}
const names = () => useGathered().map(({ name }) => name)

beforeEach(() => {
  phone.files.clear()
  phone.stuck.clear()
  findGathered('moi')
  opened.mockClear()
})

it('one alone opens « Ranger », what was read of it with it', async () => {
  const one = given('Relevé octobre.pdf')
  const seen = {
    dropped: {
      file: one.file,
      identified: { kind: 'bank_statement' as const, statements: [] },
    },
  }
  queryClient.setQueryData(seenQuery(one, true).queryKey, seen)
  await fileGiven('moi', [one], true)

  const [file] = useGathered()
  expect(file.name).toBe('Relevé octobre.pdf')
  expect(useProgress().stage).toBe('filing')
  expect(opened).toHaveBeenCalledOnce()
  const there = seenQuery({ key: keyOf(file), file }, true).queryKey
  expect(queryClient.getQueryData(there)).toEqual({
    dropped: { ...seen.dropped, file },
  })
  // Nothing of it is left where the picker put it.
  expect(phone.files.has(one.file.uri)).toBe(false)
})

it('several, or others waiting, open « Documents importés »', async () => {
  await fileGiven(
    'moi',
    [given('a.pdf'), given('IMG_2041.jpg', 'image/jpeg', 9)],
    true,
  )
  expect(useProgress().stage).toBe('arrival')
  expect(useGathered()).toMatchObject([
    { name: 'a.pdf', type: 'application/pdf' },
    { name: 'IMG_2041.jpg', type: 'image/jpeg' },
  ])
  expect(opened).not.toHaveBeenCalled()

  findGathered('autre')
  await addGathered('autre', [given('avant.pdf').file])
  await fileGiven('autre', [given('apres.pdf')], true)
  expect(names()).toEqual(['avant.pdf', 'apres.pdf'])
  expect(useProgress().stage).toBe('arrival')
  expect(opened).not.toHaveBeenCalled()
})

it('the list waits for all of them before it opens', async () => {
  const [first, second] = [given('a.pdf'), given('bb.pdf')]
  const stages: string[] = []
  const move = phone.files.set.bind(phone.files)
  const spy = vi.spyOn(phone.files, 'set').mockImplementation((uri, size) => {
    stages.push(useProgress().stage)
    return move(uri, size)
  })
  await fileGiven('moi', [first, second], true)
  spy.mockRestore()
  expect(new Set(stages.slice(0, 2))).toEqual(new Set(['filing']))
})

it('a copy « Ranger » did not take leaves the phone', () => {
  const { file } = given('bail.pdf')
  eraseCopy(file)
  expect(phone.files.size).toBe(0)
  // Moved since: nothing there any more, and nothing said of it.
  expect(() => eraseCopy(file)).not.toThrow()
})
