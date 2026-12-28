import { Injectable, Module } from '@nestjs/common'
import type { ParseIssue } from '#/common/files/parse-issue'
import type { ImportDetailDto } from '#/imports/dto/import.dto'
import type { ParsedRow } from '#/imports/parsers/parsed-row'

/** What a bank connection read for an account (#1313). */
export interface ConnectionRead {
  accountId: string
  /** Shown where a file's name is. */
  bankName: string
  rows: ParsedRow[]
  issues: ParseIssue[]
  /** The whole days read, both included. */
  days: { from: string; to: string }
  /** The bank's first read of the account: compared with it (#1526). */
  first: boolean
}

interface ConnectionImporter {
  previewConnection(read: ConnectionRead): Promise<ImportDetailDto | null>
}

/**
 * What a bank connection hands its operations to (#1313). The imports module
 * gives its service when it starts: the connections are part of what the
 * user's account needs, and the import service needs that account.
 */
@Injectable()
export class ConnectionImports {
  private importer: ConnectionImporter | null = null

  use(importer: ConnectionImporter): void {
    this.importer = importer
  }

  /** The pending import to confirm; null when there is nothing to. */
  preview(read: ConnectionRead): Promise<ImportDetailDto | null> {
    if (!this.importer) throw new Error('The imports module is not started')
    return this.importer.previewConnection(read)
  }
}

@Module({ providers: [ConnectionImports], exports: [ConnectionImports] })
export class ConnectionImportsModule {}
