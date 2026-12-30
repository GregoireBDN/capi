import { randomUUID } from 'node:crypto'
import type { documentsTable } from '#/database/schema'
import type { DocumentView } from '#/documents'
import { NOW } from './with-assistant'
import type { ReadDocuments } from '../session-documents'

/** An open vault with made-up titles, and one row to count. */
export function readyDocuments(papers: readonly Partial<DocumentView>[]): {
  row: typeof documentsTable.$inferInsert
  read: ReadDocuments
} {
  const views = papers.map(
    (paper): DocumentView => ({
      id: randomUUID(),
      kind: 'other',
      title: '',
      accountId: null,
      importId: null,
      transactionId: null,
      recurringItemId: null,
      mediaType: 'application/pdf',
      periodStart: null,
      periodEnd: null,
      sizeBytes: 1_000,
      createdAt: NOW,
      ...paper,
    }),
  )
  return {
    row: {
      kind: 'other',
      title: 'dt:v1:AAAA:AAAA',
      sizeBytes: 1_000,
      fileKey: 'pk:v1:AAAA:AAAA:AAAA',
    },
    read: () => Promise.resolve(views),
  }
}
