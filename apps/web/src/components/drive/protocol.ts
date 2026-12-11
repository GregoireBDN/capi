/**
 * Messages between an import screen and the `/drive` page it frames
 * (#898). Same origin only: the parent checks `event.origin` and that the
 * message comes from its own frame.
 */
export const DRIVE_MESSAGE_SOURCE = 'capi-drive'

/** What a screen takes from Drive: a bank file, a crypto export, a vault PDF. */
export type DriveAccept = 'releve' | 'csv' | 'pdf'

export type DriveMessage =
  | { source: typeof DRIVE_MESSAGE_SOURCE; kind: 'consent' }
  | { source: typeof DRIVE_MESSAGE_SOURCE; kind: 'picked'; fileIds: string[] }
  | { source: typeof DRIVE_MESSAGE_SOURCE; kind: 'cancel' }
  | { source: typeof DRIVE_MESSAGE_SOURCE; kind: 'error' }

export function isDriveMessage(data: unknown): data is DriveMessage {
  if (typeof data !== 'object' || data === null) return false
  const message = data as {
    source?: unknown
    kind?: unknown
    fileIds?: unknown
  }
  if (message.source !== DRIVE_MESSAGE_SOURCE) return false
  if (message.kind === 'picked')
    return (
      Array.isArray(message.fileIds) &&
      message.fileIds.length > 0 &&
      message.fileIds.length <= 20 &&
      message.fileIds.every(
        (id) => typeof id === 'string' && /^[\w-]{10,200}$/.test(id),
      )
    )
  return ['consent', 'cancel', 'error'].includes(String(message.kind))
}

/** Drive's types each screen lists (the API reads the real type from the bytes). */
export const DRIVE_MIME_TYPES: Record<DriveAccept, string> = {
  releve: 'text/csv,text/plain,application/vnd.ms-excel,application/pdf',
  csv: 'text/csv,text/plain,application/vnd.ms-excel',
  pdf: 'application/pdf',
}

export function isDriveAccept(value: unknown): value is DriveAccept {
  return value === 'releve' || value === 'csv' || value === 'pdf'
}

/** The page's own address without the Drive return marks. */
export function withoutDriveMarks(href: string, origin: string): URL {
  const url = new URL(href, origin)
  url.searchParams.delete('drive')
  url.searchParams.delete('depuis')
  return url
}

/** Where Google sends the person back: this page, marked for `key`'s Drive. */
export function driveBackPath(
  href: string,
  origin: string,
  key: string,
): string {
  const url = withoutDriveMarks(href, origin)
  url.searchParams.set('depuis', key)
  return `${url.pathname}${url.search}`
}
