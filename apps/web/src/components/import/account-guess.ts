import type { AccountDto, ImportSummaryDto } from '#/api'

/**
 * A file name without its dates (« releve_2026-11-25.csv » → « releve_.csv »):
 * the next export of the same account has the same one.
 */
export function fileStem(name: string): string {
  return name
    .toLowerCase()
    .replace(/\d{4}[-_.]?\d{2}[-_.]?\d{2}|\d{2}[-_.]\d{2}[-_.]\d{4}/g, '')
    .replace(/\(\d+\)/g, '')
    .replace(/\s+/g, '')
}

/**
 * The account a file probably goes to (#540): the one the last file of the
 * same name (dates apart) went to, among `accounts`.
 */
export function guessAccountId(
  fileName: string,
  imports: readonly ImportSummaryDto[],
  accounts: readonly AccountDto[],
): string | undefined {
  const stem = fileStem(fileName)
  const match = imports
    .filter(
      (item) =>
        fileStem(item.fileName) === stem &&
        accounts.some((a) => a.id === item.accountId),
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .at(0)
  return match?.accountId
}

/** The account shown first: the page's, else the last import's, else the first. */
export function firstAccountId(
  accounts: readonly AccountDto[],
  imports: readonly ImportSummaryDto[] | undefined,
  defaultAccountId: string | undefined,
): string {
  const known = (id: string | undefined) =>
    accounts.some((a) => a.id === id) ? id : undefined
  const latest = [...(imports ?? [])]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .find((item) => known(item.accountId))
  return (
    known(defaultAccountId) ?? latest?.accountId ?? accounts.at(0)?.id ?? ''
  )
}
