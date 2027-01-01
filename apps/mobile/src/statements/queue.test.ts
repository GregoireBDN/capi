import { stepLine, stepTitle } from '@capi/shared/next-steps'
import { beforeEach, expect, it, vi } from 'vitest'
import type { AccountDto, ImportDetailDto } from '#/api/types.gen'
import { phone } from '#/lib/phone-files.fake'
import {
  chooseStep,
  endSteps,
  importDone,
  importDropped,
  importLeft,
  importReplaced,
  inSteps,
  lookAgain,
  openSteps,
  queuedFile,
  queueItems,
  startQueue,
  stepAccount,
  stepRead,
  useSteps,
} from './queue'
import type { Queued } from './queue'
import { identifyFile, refusal } from './queries'

/** « La suite » (#1648) on the phone. Synthetic names. */

vi.mock('./queries', () => ({ identifyFile: vi.fn(), refusal: vi.fn() }))
vi.mock('expo-document-picker', () => ({}))
// Read outside a component: the store's value now.
vi.mock('react', () => ({
  useSyncExternalStore: (_: unknown, value: () => unknown) => value(),
}))
vi.mock('expo-file-system', async () =>
  (await import('#/lib/phone-files.fake')).phoneFiles(),
)

const context = {
  accounts: [{ id: 'courant', type: 'checking' }] as AccountDto[],
  imports: [],
  picked: null,
  assistant: false,
}
const picked = (name: string) => {
  phone.files.set(`choix/${name}`, 10)
  return { uri: `choix/${name}`, name, type: 'text/csv', size: 10 }
}
const add = (...names: string[]) => startQueue(names.map(picked), context)
const steps = () => useSteps()?.steps ?? []
const names = () => steps().map(({ item }) => item.file.name)
const detail = (id: string) =>
  ({
    id,
    preview: { rows: [], missingExpected: [{}] },
  }) as never as ImportDetailDto
const held = () =>
  [...phone.files.keys()].filter((uri) => /\.(csv|pdf)$/.test(uri))

beforeEach(() => {
  openSteps('personne')
  phone.files.clear()
  phone.texts.clear()
  openSteps('moi')
})

it('one file alone needs no list, several are a step each', async () => {
  expect(await add('a.csv')).toBe(false)
  stepRead(steps()[0].key, detail('a'))
  expect(inSteps('a')).toBe(false)
  expect(await add('b.csv')).toBe(true)
  expect(names()).toEqual(['b.csv', 'a.csv'])
  expect(inSteps('a')).toBe(true)
  expect(inSteps('ailleurs')).toBe(false)
})

it('a statement validated ticks its step, its file still there to keep', async () => {
  await add('a.csv', 'b.csv')
  const [a] = steps()
  stepRead(a.key, detail('a'))
  expect(steps()[0].said).toBe('1 à décider')
  importDone('a', 3)
  importDone('a', 0)
  expect(steps()[0]).toMatchObject({
    done: true,
    said: '3 opérations ajoutées',
  })
  expect(queuedFile('a')?.name).toBe('a.csv')
})

it('found again as it was left when the iPhone closed Capi', async () => {
  await add('a.csv', 'b.csv', 'c.csv')
  stepRead(steps()[0].key, detail('a'))
  importDone('a', 3)
  chooseStep(steps()[2].key)
  const before = useSteps()
  openSteps('autre')
  expect(useSteps()).toBeNull()
  openSteps('moi')
  expect(useSteps()).toEqual(before)
  expect(queuedFile('a')?.uri).toMatch(/^cache\/suite\/moi\/.+\/a\.csv$/)
})

it('a file the iPhone emptied takes its step with it', async () => {
  await add('a.csv', 'b.csv')
  const [a] = steps()
  if (a.item.kind === 'statement') phone.files.delete(a.item.file.uri)
  openSteps('autre')
  openSteps('moi')
  expect(names()).toEqual(['b.csv'])
})

it('a PDF added without a network is looked at again in its place (#1888)', async () => {
  vi.mocked(identifyFile).mockRejectedValueOnce(new Error('réseau'))
  await startQueue([picked('releve.pdf'), picked('b.csv')], context)
  const [failed] = steps()
  expect(failed.item).toMatchObject({ kind: 'error', again: true })
  vi.mocked(identifyFile).mockResolvedValueOnce({
    kind: 'bank_statement',
    statements: [
      { index: 0, accountKind: 'checking', accountId: null, matchedBy: null },
    ],
  } as never)
  await lookAgain(failed, context)
  expect(steps().map(({ item }) => item.kind)).toEqual([
    'statement',
    'statement',
  ])
  expect(names()).toEqual(['releve.pdf', 'b.csv'])
  expect(held()).toHaveLength(2)
})

it('a PDF Capi refuses is not offered again', async () => {
  vi.mocked(identifyFile).mockRejectedValueOnce(new Error('refusé'))
  vi.mocked(refusal).mockReturnValueOnce({ status: 400, apiMessage: 'The PDF' })
  await startQueue([picked('releve.pdf')], context)
  expect(steps()[0].item).not.toHaveProperty('again')
})

it('one PDF of two accounts is held once, until both are gone', async () => {
  const file = picked('releve.pdf')
  const part = (accountId: string | null): Queued => ({
    kind: 'statement',
    file,
    accountId,
    month: '2026-10',
  })
  await queueItems([part('courant'), part(null)])
  expect(held()).toHaveLength(1)
  stepAccount(steps()[1].key, 'livret')
  const several = { name: (id: string) => id, several: true }
  expect(steps().map((step) => stepLine(step, several))).toEqual([
    'courant',
    'livret',
  ])
  expect(stepTitle(steps()[0], '2026-12')).toBe('Relevé d’octobre')
  stepRead(steps()[0].key, detail('a'))
  importDropped('a')
  expect(held()).toHaveLength(1)
  stepRead(steps()[0].key, detail('b'))
  importDropped('b')
  expect(useSteps()).toBeNull()
  expect(phone.files.size).toBe(0)
})

it('read again with another format, the new preview takes its place', async () => {
  await add('a.csv')
  stepRead(steps()[0].key, detail('a'))
  importReplaced('a', detail('a2'))
  expect(queuedFile('a')).toBeUndefined()
  expect(queuedFile('a2')?.name).toBe('a.csv')
})

it('done, nothing is left on the phone', async () => {
  await add('a.csv')
  stepRead(steps()[0].key, detail('a'))
  importDone('a', 3)
  importLeft('a')
  expect(phone.files.size).toBe(0)
  await add('a.csv', 'b.csv')
  stepRead(steps()[0].key, detail('a'))
  importLeft('a')
  expect(steps()).toHaveLength(2)
  endSteps()
  expect(phone.files.size).toBe(0)
})
