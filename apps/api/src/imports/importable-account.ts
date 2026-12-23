import { BadRequestException } from '@nestjs/common'
import { eq } from 'drizzle-orm'
import { isImportedAccount } from '#/accounts'
import { accountsTable } from '#/database/schema'
import type { Executor } from './import-detail'

/** The account rows are imported into, refused when it takes no import. */
export async function accountForImport(executor: Executor, accountId: string) {
  const [account] = await executor
    .select()
    .from(accountsTable)
    .where(eq(accountsTable.id, accountId))
    .limit(1)
  if (!account) {
    throw new BadRequestException('accountId does not match any account')
  }
  if (!isImportedAccount(account)) {
    throw new BadRequestException(
      'Bank exports can only be imported into a checking or savings account fed by imports (not « Solde seul »)',
    )
  }
  if (account.archivedAt) {
    throw new BadRequestException('Cannot import into an archived account')
  }
  return account
}
