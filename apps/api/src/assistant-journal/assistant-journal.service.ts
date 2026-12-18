import { Injectable } from '@nestjs/common'
import { monthOf } from '#/common/calendar'
import { and, desc, eq, gte, lt } from 'drizzle-orm'
import { DatabaseService } from '#/database/database.service'
import {
  ASSISTANT_ACTION_MAX_IDS,
  ASSISTANT_ACTION_RETENTION_MONTHS,
  assistantActionsTable,
  oauthClientsTable,
  oauthGrantsTable,
  personalAccessTokensTable,
} from '#/database/schema'
import type { AssistantJournalEntryDto } from './assistant-journal.dto'
import type { JournalEntry } from './journal-routes'

/** The access that wrote: a personal access token or a connected app. */
export interface JournalAccess {
  id: string
  kind?: 'oauth'
}

/** The oldest entry kept (#1058): twelve months back from `now`. */
function journalCutoff(now: Date): Date {
  const cutoff = new Date(now)
  cutoff.setUTCMonth(cutoff.getUTCMonth() - ASSISTANT_ACTION_RETENTION_MONTHS)
  return cutoff
}

/**
 * The assistants' journal (#1058): one entry per write an assistant made,
 * in the request's own transaction, and the list the Assistants page shows.
 */
@Injectable()
export class AssistantJournalService {
  constructor(private readonly database: DatabaseService) {}

  /**
   * Writes `entry` for `access`, in the request's transaction: a write that
   * fails leaves no entry, and an entry that fails undoes the write. Entries
   * older than twelve months go at the same time.
   */
  async record(
    access: JournalAccess,
    entry: JournalEntry,
    now = new Date(),
  ): Promise<void> {
    const { db } = this.database
    const oauth = access.kind === 'oauth'
    await db.insert(assistantActionsTable).values({
      tokenId: oauth ? null : access.id,
      grantId: oauth ? access.id : null,
      subject: entry.subject,
      verb: entry.verb,
      rowCount: Math.max(entry.rowCount, 0),
      rowIds: entry.rowIds.slice(0, ASSISTANT_ACTION_MAX_IDS),
      month: entry.month ?? null,
      createdAt: now,
      updatedAt: now,
    })
    await db
      .delete(assistantActionsTable)
      .where(lt(assistantActionsTable.createdAt, journalCutoff(now)))
  }

  /** The latest entries, newest first, with the access that wrote each. */
  async list(
    options: { before?: Date; limit: number },
    now = new Date(),
  ): Promise<AssistantJournalEntryDto[]> {
    const a = assistantActionsTable
    const rows = await this.database.db
      .select({
        id: a.id,
        createdAt: a.createdAt,
        subject: a.subject,
        verb: a.verb,
        rowCount: a.rowCount,
        rowIds: a.rowIds,
        month: a.month,
        tokenId: a.tokenId,
        tokenName: personalAccessTokensTable.name,
        grantId: a.grantId,
        clientName: oauthClientsTable.clientName,
        redirectUris: oauthClientsTable.redirectUris,
      })
      .from(a)
      .leftJoin(
        personalAccessTokensTable,
        eq(personalAccessTokensTable.id, a.tokenId),
      )
      .leftJoin(oauthGrantsTable, eq(oauthGrantsTable.id, a.grantId))
      .leftJoin(
        oauthClientsTable,
        eq(oauthClientsTable.id, oauthGrantsTable.clientId),
      )
      .where(
        and(
          gte(a.createdAt, journalCutoff(now)),
          options.before ? lt(a.createdAt, options.before) : undefined,
        ),
      )
      .orderBy(desc(a.createdAt), desc(a.id))
      .limit(options.limit)
    return rows.map((row) => ({
      id: row.id,
      createdAt: row.createdAt,
      subject: row.subject,
      verb: row.verb,
      rowCount: row.rowCount,
      rowIds: row.rowIds,
      month: row.month ? monthOf(row.month) : null,
      access: row.grantId
        ? {
            kind: 'app' as const,
            id: row.grantId,
            name: row.clientName ?? '',
            host: hostOf(row.redirectUris?.[0]),
          }
        : {
            kind: 'token' as const,
            id: row.tokenId ?? '',
            name: row.tokenName ?? '',
            host: null,
          },
    }))
  }
}

function hostOf(uri: string | undefined): string | null {
  if (!uri) return null
  try {
    return new URL(uri).host
  } catch {
    return null
  }
}
