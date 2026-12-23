import { useQuery } from '@tanstack/react-query'
import type { AccountDto, CategoryDto } from '#/api/types.gen'
import { queueOwner } from './queue'
import { savedAddLists } from './lists'
import type { AddLists } from './lists'

/** The rest of an account, unknown here: the phone keeps no balance. */
const UNKNOWN_ACCOUNT = {
  institution: null,
  position: 0,
  archivedAt: null,
  balanceCents: null,
  balanceDate: null,
  cryptoSource: null,
  cryptoProvider: null,
  cryptoSyncedAt: null,
  investedBaseCents: null,
  investedBaseOn: null,
  openedOn: null,
  balanceOnly: false,
  expiresOn: null,
  createdAt: '',
  updatedAt: '',
} satisfies Partial<AccountDto>

const UNKNOWN_CATEGORY = {
  archivedAt: null,
  createdAt: '',
  updatedAt: '',
} satisfies Partial<CategoryDto>

export interface SavedLists {
  categories: CategoryDto[]
  accounts: AccountDto[]
  mostUsed: AddLists['mostUsed']
}

async function readSaved(): Promise<SavedLists | null> {
  // No store in this browser: nothing kept.
  const saved = await savedAddLists().catch(() => undefined)
  if (!saved || saved.userId !== queueOwner()) return null
  const { categories, accounts, mostUsed } = saved.value
  return {
    categories: categories.map((kept) => ({ ...UNKNOWN_CATEGORY, ...kept })),
    accounts: accounts.map((kept) => ({ ...UNKNOWN_ACCOUNT, ...kept })),
    mostUsed,
  }
}

/**
 * The names kept on the phone, for what the server has not given yet: any
 * page can lose the connection before it loaded them. Read when `needed`.
 */
export function useSavedLists(needed: boolean): SavedLists | null {
  const saved = useQuery({
    queryKey: ['offline', 'lists'],
    queryFn: readSaved,
    networkMode: 'always',
    staleTime: 0,
    enabled: needed,
  })
  return saved.data ?? null
}
