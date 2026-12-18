import {
  BadGatewayException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common'
import {
  DriveGrants,
  DRIVE_PICKER_CONFIG,
  type DrivePickerConfig,
} from '#/auth'
import { SECOND_MS } from '#/common/durations'
import { DOCUMENT_MAX_BYTES } from '#/database/schema'
import { sniffMediaType } from '#/documents'

/** Google's token revocation gets this long before it is given up. */
const DRIVE_REVOKE_TIMEOUT_MS = 10 * SECOND_MS
/** A Drive listing or download gets this long. */
const DRIVE_FETCH_TIMEOUT_MS = 20 * SECOND_MS

/** Injection token: the `fetch` Drive calls go through (specs swap it). */
export const DRIVE_FETCH = Symbol('DRIVE_FETCH')
export type DriveFetch = typeof fetch

/** Drive's file API (v3). */
export const DRIVE_FILES_URL = 'https://www.googleapis.com/drive/v3/files'

/** The vault's limit: the largest file any screen takes (imports take 5 MB). */
export const DRIVE_FILE_MAX_BYTES = DOCUMENT_MAX_BYTES

/** What the Picker needs in the browser (#898). */
export interface DrivePicker {
  available: boolean
  accessToken: string | null
  expiresAt: Date | null
  apiKey: string | null
  appId: string | null
}

export interface DriveFile {
  name: string
  mediaType: string
  content: Buffer
}

/** A picked file's own type: a PDF or photo by its bytes, else plain text (a CSV). */
function driveMediaType(content: Buffer): string | null {
  const sniffed = sniffMediaType(content)
  if (sniffed) return sniffed
  // A CSV: text without NUL bytes (Windows-1252 or UTF-8, the import decodes it).
  return content.length > 0 && !content.includes(0) ? 'text/csv' : null
}

/**
 * A file from Google Drive (#898). Google's Picker, in the browser, lets
 * the person pick it; Capi then holds `drive.file` access to that file
 * only. The API downloads it with the access kept in memory
 * (`DriveGrants`) and hands it back to the page, which sends it to the
 * import or the vault like a file from the phone: same checks, same
 * preview. Nothing of Drive is stored or logged (no file name, id,
 * content or token), only a fixed reason when Google refuses.
 */
@Injectable()
export class DriveService {
  private readonly logger = new Logger(DriveService.name)

  constructor(
    @Inject(DriveGrants) private readonly grants: DriveGrants,
    @Inject(DRIVE_PICKER_CONFIG)
    private readonly config: DrivePickerConfig | null,
    @Inject(DRIVE_FETCH) private readonly fetchFn: DriveFetch,
  ) {}

  picker(userId: string): DrivePicker {
    const grant = this.config ? this.grants.get(userId) : undefined
    return {
      available: this.config !== null,
      accessToken: grant?.accessToken ?? null,
      expiresAt: grant?.expiresAt ?? null,
      apiKey: this.config?.apiKey ?? null,
      appId: this.config?.appId ?? null,
    }
  }

  /** Forget the access now (the Picker closed, or « Oublier Drive »). */
  async forget(userId: string): Promise<void> {
    const grant = this.grants.forget(userId)
    if (!grant) return
    try {
      // Google drops the token; the person's consent stays until revoked there.
      await this.fetchFn('https://oauth2.googleapis.com/revoke', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token: grant.accessToken }).toString(),
        signal: AbortSignal.timeout(DRIVE_REVOKE_TIMEOUT_MS),
      })
    } catch {
      this.logger.warn('Drive token revocation failed')
    }
  }

  /**
   * The picked file, at most `DRIVE_FILE_MAX_BYTES`. 404 without a live
   * access (ask Google again) or when Drive says no (a file not picked
   * through Capi is out of `drive.file`'s reach).
   */
  async download(userId: string, fileId: string): Promise<DriveFile> {
    const grant = this.config ? this.grants.get(userId) : undefined
    if (!grant) throw new NotFoundException('No Drive access')
    const call = (query: string) =>
      this.call(
        userId,
        `${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}?${query}`,
        grant.accessToken,
      )

    const meta = await call('fields=name,size&supportsAllDrives=true')
    const { name, size } = (await meta.json()) as {
      name?: unknown
      size?: unknown
    }
    if (typeof size === 'string' && Number(size) > DRIVE_FILE_MAX_BYTES)
      throw new PayloadTooLargeException()

    const media = await call('alt=media&supportsAllDrives=true')
    const content = await readCapped(media, DRIVE_FILE_MAX_BYTES)
    const mediaType = driveMediaType(content)
    if (!mediaType) throw new UnsupportedMediaTypeException()
    return {
      name:
        typeof name === 'string' && name.length > 0
          ? name.slice(0, 200)
          : 'drive',
      mediaType,
      content,
    }
  }

  private async call(
    userId: string,
    url: string,
    accessToken: string,
  ): Promise<Response> {
    let response: Response
    try {
      response = await this.fetchFn(url, {
        headers: { authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(DRIVE_FETCH_TIMEOUT_MS),
      })
    } catch {
      this.logger.warn('Drive unreachable')
      throw new BadGatewayException('Drive unreachable')
    }
    if (response.ok) return response
    // 401: the access ended early (revoked); 403/404: not a picked file.
    if (response.status === 401) this.grants.forget(userId)
    if ([401, 403, 404].includes(response.status))
      throw new NotFoundException('Not a file Capi may read')
    this.logger.warn(`Drive answered ${response.status}`)
    throw new BadGatewayException('Drive unreachable')
  }
}

/** The body, refused past `max` bytes without reading the rest. */
async function readCapped(response: Response, max: number): Promise<Buffer> {
  const reader = response.body?.getReader()
  if (!reader) return Buffer.alloc(0)
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > max) {
      await reader.cancel()
      throw new PayloadTooLargeException()
    }
    chunks.push(value)
  }
  return Buffer.concat(chunks)
}
