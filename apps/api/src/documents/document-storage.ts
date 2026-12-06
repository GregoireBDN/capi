import { Injectable } from '@nestjs/common'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { env } from '#/config/env'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/**
 * The vault's files on disk (#789): `DOCUMENTS_DIR/<user id>/<document id>`,
 * already encrypted by the caller. A name is always a row id, never a title.
 * A file is written to a temporary name first and renamed, so a half-written
 * file never takes a document's name. Logs nothing.
 */
@Injectable()
export class DocumentStorage {
  private root = resolve(env.DOCUMENTS_DIR)

  /** Specs write to a throwaway directory. */
  useRoot(root: string): void {
    this.root = resolve(root)
  }

  private path(userId: string, documentId?: string): string {
    if (!UUID.test(userId) || (documentId && !UUID.test(documentId))) {
      throw new Error('Invalid document path')
    }
    return documentId
      ? join(this.root, userId, documentId)
      : join(this.root, userId)
  }

  async write(userId: string, documentId: string, file: Buffer): Promise<void> {
    const dir = this.path(userId)
    await mkdir(dir, { recursive: true, mode: 0o700 })
    const target = this.path(userId, documentId)
    const temporary = `${target}.part`
    await writeFile(temporary, file, { mode: 0o600 })
    await rename(temporary, target)
  }

  read(userId: string, documentId: string): Promise<Buffer> {
    return readFile(this.path(userId, documentId))
  }

  async remove(userId: string, documentId: string): Promise<void> {
    await rm(this.path(userId, documentId), { force: true })
  }

  /** Every file of a user (their account is deleted). */
  async removeUser(userId: string): Promise<void> {
    await rm(this.path(userId), { recursive: true, force: true })
  }
}
