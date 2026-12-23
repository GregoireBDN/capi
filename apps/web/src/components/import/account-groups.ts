import type { AccountDto, ImportSummaryDto } from '#/api'
import type { AccountImports } from './ImportAccountRow'

/**
 * Each bank account's imports, grouped, plus any other account an import
 * went to (an archived one): one card each, newest import first, the
 * account `firstId` before the others.
 */
export function groupByAccount(
  accounts: readonly AccountDto[],
  imports: readonly ImportSummaryDto[],
  firstId?: string,
): AccountImports[] {
  const groups = new Map<string, AccountImports>(
    accounts.map((a) => [
      a.id,
      {
        id: a.id,
        name: a.name,
        type: a.type,
        institution: a.institution,
        imports: [],
      },
    ]),
  )
  for (const item of imports) {
    let group = groups.get(item.accountId)
    if (!group) {
      group = {
        id: item.accountId,
        name: item.accountName,
        type: 'checking',
        institution: null,
        imports: [],
      }
      groups.set(item.accountId, group)
    }
    group.imports.push(item)
  }
  const at = (item: ImportSummaryDto) => item.committedAt ?? item.createdAt
  for (const group of groups.values()) {
    group.imports.sort((a, b) => at(b).localeCompare(at(a)))
  }
  return [...groups.values()].sort(
    (a, b) => Number(b.id === firstId) - Number(a.id === firstId),
  )
}
