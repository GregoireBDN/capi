// @vitest-environment node
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import type { AccountDto, CategoryDto } from '#/api/types.gen'
import {
  addListsOf,
  forgetAddLists,
  saveAddLists,
  savedAddLists,
} from './lists'
import {
  keepEntry,
  newEntryKey,
  pendingEntries,
  setQueueOwner,
  wipeQueue,
} from './queue'

/** What adding shows without a connection (#1294). Synthetic data. */

const ME = 'user-one'
const OTHER = 'user-two'

const category = (overrides: Partial<CategoryDto> = {}): CategoryDto => ({
  id: 'category',
  slug: 'courses',
  name: 'Courses',
  kind: 'expense',
  color: '#aabbcc',
  icon: null,
  archivedAt: null,
  createdAt: '',
  updatedAt: '',
  ...overrides,
})

const account = (overrides: Partial<AccountDto> = {}) =>
  ({
    id: 'account',
    name: 'Compte fictif',
    type: 'checking',
    institution: 'Banque fictive',
    archivedAt: null,
    balanceCents: 123456,
    ...overrides,
  }) as AccountDto

const mostUsed = { expense: ['category'], income: [] }
const lists = addListsOf([category()], [account()], mostUsed)

beforeEach(async () => {
  await forgetAddLists()
  for (const user of [ME, OTHER]) {
    setQueueOwner(user)
    await wipeQueue()
  }
  setQueueOwner(ME)
})

describe('the lists adding shows offline', () => {
  it('keeps names only, never a balance', () => {
    expect(lists.accounts).toEqual([
      { id: 'account', name: 'Compte fictif', type: 'checking' },
    ])
    expect(JSON.stringify(lists)).not.toContain('123456')
  })

  it('leaves out what is archived, investments and gift cards', () => {
    const kept = addListsOf(
      [category(), category({ id: 'old', archivedAt: '2026-01-01' })],
      [
        account(),
        account({ id: 'closed', archivedAt: '2026-01-01' }),
        account({ id: 'pea', type: 'brokerage' }),
        account({ id: 'gift', type: 'gift_card' }),
        account({ id: 'card', type: 'meal_voucher' }),
      ],
      mostUsed,
    )
    expect(kept.categories.map(({ id }) => id)).toEqual(['category'])
    expect(kept.accounts.map(({ id }) => id)).toEqual(['account', 'card'])
  })

  it('gives them back with their user', async () => {
    expect(await savedAddLists()).toBeUndefined()
    await saveAddLists(ME, lists)
    expect(await savedAddLists()).toEqual({ userId: ME, value: lists })
  })

  it('keeps the last user’s only', async () => {
    await saveAddLists(ME, lists)
    await saveAddLists(OTHER, { ...lists, categories: [] })
    expect((await savedAddLists())?.userId).toBe(OTHER)
  })

  it('goes with the user on signing out', async () => {
    await saveAddLists(ME, lists)
    await wipeQueue()
    expect(await savedAddLists()).toBeUndefined()
  })

  it('is forgotten without a session, what waits stays', async () => {
    await saveAddLists(ME, lists)
    await keepEntry(
      newEntryKey(),
      {
        amountCents: 1250,
        kind: 'expense',
        direction: 'out',
        categoryId: 'category',
        bookingDate: '2026-12-23',
        label: null,
        accountId: 'account',
        isOneOff: false,
        note: null,
      },
      { sent: false },
    )
    await forgetAddLists()
    expect(await savedAddLists()).toBeUndefined()
    expect(await pendingEntries(ME)).toHaveLength(1)
  })
})
