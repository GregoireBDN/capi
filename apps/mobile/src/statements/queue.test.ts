import { beforeEach, expect, it, vi } from 'vitest'
import type { AccountDto } from '#/api/types.gen'
import {
  queuedFile,
  queueHasNext,
  queueNext,
  queuePreviewed,
  startQueue,
} from './queue'

/** Files shared while others wait (#1640). Synthetic names. */

vi.mock('./queries', () => ({ identifyFile: vi.fn(), refusal: vi.fn() }))

const context = {
  accounts: [{ id: 'courant', type: 'checking' }] as AccountDto[],
  imports: [],
  picked: null,
  assistant: false,
}
const csv = (name: string) => ({
  uri: `cache/${name}`,
  name,
  type: 'text/csv',
  size: 10,
})
const add = (...names: string[]) => startQueue(names.map(csv), context)

/** The files left, in the order they are read. */
function left(): string[] {
  const names: string[] = []
  for (;;) {
    queuePreviewed('now')
    const file = queuedFile('now')
    if (!file) return names
    names.push(file.name)
    queueNext()
  }
}

beforeEach(() => void left())

it('reads the files added together one after the other', async () => {
  await add('a.csv', 'b.csv')
  expect(left()).toEqual(['a.csv', 'b.csv'])
})

it('a file shared comes first, and those not read yet stay', async () => {
  await add('a.csv', 'b.csv')
  await add('c.csv')
  expect(left()).toEqual(['c.csv', 'a.csv', 'b.csv'])
})

it('the one whose preview was open comes back after, still previewed', async () => {
  await add('a.csv', 'b.csv')
  queuePreviewed('preview-a')
  await add('c.csv')
  expect(queuedFile('preview-a')).toBeUndefined()
  queueNext()
  expect(queuedFile('preview-a')?.name).toBe('a.csv')
  expect(queueHasNext('preview-a')).toBe(true)
  queueNext()
  expect(left()).toEqual(['b.csv'])
})

it('nothing to read leaves the queue as it was', async () => {
  await add('a.csv')
  await add()
  expect(left()).toEqual(['a.csv'])
})
