import { Injectable } from '@nestjs/common'
import type { FastifyRequest } from 'fastify'
import { DocumentsService, type DocumentView, VaultService } from '#/documents'

/** The documents of a question's session; `null` while its vault is closed. */
export type ReadDocuments = () => Promise<readonly DocumentView[] | null>

/**
 * The vault as the session that asks sees it (#1713): titles are read only
 * while it is open there, and reading them counts as a use, as on
 * « Documents ». An access token never has it open.
 */
@Injectable()
export class SessionDocuments {
  constructor(
    private readonly vault: VaultService,
    private readonly documents: DocumentsService,
  ) {}

  of(userId: string, request: FastifyRequest): ReadDocuments {
    return async () => {
      if (!(await this.vault.openUntil(userId, request))) return null
      const keys = await this.vault.use(userId, request)
      return this.documents.list(keys, userId)
    }
  }
}
