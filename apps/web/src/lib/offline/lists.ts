import type { AccountDto, CategoryDto } from '#/api/types.gen'
import type { KeptFigures } from './figures'
import { clearLists, readLists, writeLists } from './store'

/**
 * What adding an expense shows, kept encrypted on the phone so it opens
 * without a connection (#1294): names, icons and colours only. The figures
 * beside them are what Capi shows opened without one (#1295, `figures.ts`).
 */
export interface AddLists {
  categories: Pick<
    CategoryDto,
    'id' | 'slug' | 'name' | 'kind' | 'color' | 'icon'
  >[]
  accounts: Pick<AccountDto, 'id' | 'name' | 'type'>[]
  /** The ids of the categories used most, first. */
  mostUsed: { expense: string[]; income: string[] }
  /** Missing until they were read once. */
  figures?: KeptFigures
}

/** Picks what is kept, field by field: a new field is never kept unseen. */
export function addListsOf(
  categories: readonly CategoryDto[],
  accounts: readonly AccountDto[],
  mostUsed: AddLists['mostUsed'],
): AddLists {
  return {
    categories: categories
      .filter((category) => !category.archivedAt)
      .map(({ id, slug, name, kind, color, icon }) => ({
        id,
        slug,
        name,
        kind,
        color,
        icon,
      })),
    accounts: accounts
      .filter((account) => !account.archivedAt && noBalanceNeeded(account))
      .map(({ id, name, type }) => ({ id, name, type })),
    mostUsed,
  }
}

/** A gift card pays up to what is left on it, which is not kept. */
function noBalanceNeeded({ type }: AccountDto): boolean {
  return type === 'checking' || type === 'savings' || type === 'meal_voucher'
}

export function saveAddLists(userId: string, lists: AddLists) {
  return writeLists(userId, lists)
}

/** The last user's lists; undefined when signed out or never opened. */
export function savedAddLists() {
  return readLists<AddLists>()
}

/** On the sign-in page: without a session, nothing opens offline. */
export function forgetAddLists() {
  return clearLists()
}
