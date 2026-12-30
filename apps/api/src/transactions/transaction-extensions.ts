import { Injectable } from '@nestjs/common'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type * as schema from '#/database/schema'
import type {
  TransactionDto,
  TransactionPrepaidSuggestionDto,
} from './dto/transaction.dto'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

/**
 * « Payé chaque année ? » on the debits to review of a listed page (#439), by
 * transaction id. The recurring domain provides it.
 */
export type PrepaidSuggestionsReader = (
  executor: Db | Tx,
  rows: readonly TransactionDto[],
) => Promise<Map<string, TransactionPrepaidSuggestionDto>>

/**
 * Extension points of the transactions domain, filled by the modules that
 * build on it when they start (Nest `onModuleInit`), so transactions never
 * imports them (#1150).
 */
@Injectable()
export class TransactionExtensions {
  private prepaid: PrepaidSuggestionsReader | null = null

  registerPrepaidSuggestions(reader: PrepaidSuggestionsReader): this {
    this.prepaid = reader
    return this
  }

  /** The prepaid suggestions reader; null when recurring is not loaded. */
  prepaidSuggestions(): PrepaidSuggestionsReader | null {
    return this.prepaid
  }
}
