import { Injectable } from '@nestjs/common'
import { and, desc, gte, inArray, sql } from 'drizzle-orm'
import { DatabaseService } from '#/database/database.service'
import {
  databaseAccessesTable,
  SHOWN_DATABASE_ACCESS_KINDS,
} from './database-access.schema'
import type { DatabaseAccessesDto } from './transparency.dto'

/** How far back users see the accesses; the table keeps 13 months. */
export const DATABASE_ACCESS_MONTHS = 12

/** At most this many lines: past it, the operator has a lot to explain. */
const MAX_LINES = 200

/**
 * The database access log (#743, ADR 0011 option A), as users see it: the
 * operator's direct accesses and copies, never the deploys or the nightly
 * backup. Read as the user (`capi_app` may only read the table).
 */
@Injectable()
export class TransparencyService {
  constructor(private readonly database: DatabaseService) {}

  async databaseAccesses(): Promise<DatabaseAccessesDto> {
    const db = this.database.db
    const [rows, recorded] = await Promise.all([
      db
        .select({
          at: databaseAccessesTable.createdAt,
          kind: databaseAccessesTable.kind,
        })
        .from(databaseAccessesTable)
        .where(
          and(
            inArray(databaseAccessesTable.kind, [
              ...SHOWN_DATABASE_ACCESS_KINDS,
            ]),
            gte(
              databaseAccessesTable.createdAt,
              sql`now() - make_interval(months => ${DATABASE_ACCESS_MONTHS})`,
            ),
          ),
        )
        .orderBy(desc(databaseAccessesTable.createdAt))
        .limit(MAX_LINES),
      this.isRecorded(),
    ])
    return {
      recorded,
      months: DATABASE_ACCESS_MONTHS,
      accesses: rows.map((r) => ({
        at: r.at.toISOString(),
        kind: r.kind as 'direct' | 'dump',
      })),
    }
  }

  /** The login event trigger exists, is on, and `capi_app` signs in. */
  private async isRecorded(): Promise<boolean> {
    const rows = await this.database.db.execute<{ recorded: boolean }>(sql`
      SELECT EXISTS (
        SELECT 1 FROM pg_event_trigger
         WHERE evtname = 'database_access_on_login' AND evtenabled <> 'D'
      ) AND EXISTS (
        SELECT 1 FROM pg_roles WHERE rolname = 'capi_app' AND rolcanlogin
      ) AS recorded
    `)
    return rows[0]?.recorded === true
  }
}
