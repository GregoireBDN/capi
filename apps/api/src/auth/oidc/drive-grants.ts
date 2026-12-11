import { Injectable } from '@nestjs/common'

/** Google's scope for the files the person picks, and nothing else (#898). */
export const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file'

/** Less than this left, the access is asked again rather than handed out. */
const MARGIN_MS = 2 * 60 * 1000

export interface DriveGrant {
  accessToken: string
  expiresAt: Date
}

/**
 * Google Drive access tokens (#898), in this API process's memory only:
 * never written to the database, a file or a log, never a refresh token.
 * Each lasts what Google gives (about an hour), then the next « Drive »
 * asks Google again (a quick trip once the person said yes). A restart
 * forgets them all.
 */
@Injectable()
export class DriveGrants {
  private readonly grants = new Map<string, DriveGrant>()

  put(userId: string, grant: DriveGrant): void {
    this.sweep()
    this.grants.set(userId, grant)
  }

  /** The user's access while it has a few minutes left, else nothing. */
  get(userId: string): DriveGrant | undefined {
    const grant = this.grants.get(userId)
    if (!grant) return undefined
    if (grant.expiresAt.getTime() - Date.now() < MARGIN_MS) {
      this.grants.delete(userId)
      return undefined
    }
    return grant
  }

  forget(userId: string): DriveGrant | undefined {
    const grant = this.grants.get(userId)
    this.grants.delete(userId)
    return grant
  }

  private sweep(): void {
    const now = Date.now()
    for (const [userId, grant] of this.grants)
      if (grant.expiresAt.getTime() <= now) this.grants.delete(userId)
  }
}
