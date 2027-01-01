/**
 * A name no account has yet: as asked, else numbered from 2 (« Livret 2 »,
 * « Ledger 2 »).
 */
export function freeAccountName(
  base: string,
  taken: readonly string[],
): string {
  if (!taken.includes(base)) return base
  let number = 2
  while (taken.includes(`${base} ${number}`)) number += 1
  return `${base} ${number}`
}
