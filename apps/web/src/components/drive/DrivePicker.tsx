import { Sheet, SheetContent, useIsMobile } from '@capi/ui'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  driveControllerFile,
  driveControllerPicker,
  oidcControllerDrive,
} from '#/api'
import {
  EditorHeader,
  editorSide,
  FORM_SHEET_SCREEN,
} from '#/components/sheets/form-sheet'
import { useModuleQuery } from '#/lib/modules'
import { unwrap } from '#/lib/queries'
import { driveBackPath, isDriveMessage, withoutDriveMarks } from './protocol'
import type { DriveAccept } from './protocol'

/** Drive is set up on this server (never on staging, previews, local runs). */
export const driveAvailableQuery = {
  queryKey: ['drive', 'available'] as const,
  queryFn: async () =>
    (await unwrap(driveControllerPicker({ throwOnError: false }))).available,
  staleTime: Infinity,
  retry: false,
}

/** Whether Drive can be used: never while the documents module is off (#982). */
function useDriveAvailable(): boolean {
  return useModuleQuery('documents', driveAvailableQuery).data === true
}

/** The return already claimed by a sheet: one reopens, never two. */
let claimedReturn: string | null = null

/**
 * True when this page was just reached back from Google for `key`'s Drive
 * (#898): the sheet holding that Drive reopens itself (the first one
 * mounted, if a page holds two).
 */
export function useDriveReturn(key: string): boolean {
  const [back, setBack] = useState(false)
  useEffect(() => {
    const href = window.location.href
    if (new URL(href).searchParams.get('depuis') !== key) return
    if (claimedReturn === href) return
    claimedReturn = href
    setBack(true)
  }, [key])
  return back
}

/** A picked file, fetched through the API with its Drive name. */
async function fetchDriveFile(fileId: string): Promise<File> {
  const result = await driveControllerFile({
    path: { fileId },
    parseAs: 'blob',
    throwOnError: false,
  })
  const blob: unknown = result.data
  const response = result.response
  if (!response?.ok || !(blob instanceof Blob))
    throw new Error(String(response?.status ?? 0))
  const header = response.headers.get('x-file-name')
  let name = 'drive'
  try {
    if (header) name = decodeURIComponent(header)
  } catch {
    // A name Drive sent oddly: the file still goes.
  }
  return new File([blob], name, {
    type: response.headers.get('content-type')?.split(';')[0] ?? '',
  })
}

interface DrivePickerOptions {
  /** Names this screen's Drive for the trip to Google and back. */
  driveKey: string
  accept: DriveAccept
  multiple?: boolean
  onFiles: (files: File[]) => void
}

/**
 * Picking files in Google Drive (#898). `open()` shows Google's Picker in
 * a sheet (a frame of the `/drive` page, the only one allowed to load
 * Google); the first time in about an hour, the whole page goes to Google
 * for `drive.file` and comes back here, where the Picker opens by itself.
 * The picked files come through the API as `File`s, for the same import
 * or vault steps as a file from the phone.
 */
export function useDrivePicker({
  driveKey,
  accept,
  multiple = false,
  onFiles,
}: DrivePickerOptions): {
  available: boolean
  open: () => void
  busy: boolean
  error: string | null
  sheet: ReactNode
} {
  const available = useDriveAvailable()
  const [opened, setOpened] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const isMobile = useIsMobile()
  const onFilesRef = useRef(onFiles)
  onFilesRef.current = onFiles

  // Back from Google: open the Picker, or say it did not work.
  useEffect(() => {
    const url = new URL(window.location.href)
    if (url.searchParams.get('depuis') !== driveKey) return
    const state = url.searchParams.get('drive')
    const clean = withoutDriveMarks(url.href, url.origin)
    window.history.replaceState(
      window.history.state,
      '',
      `${clean.pathname}${clean.search}`,
    )
    if (state === 'ouvert') setOpened(true)
    else if (state === 'erreur')
      setError('Google Drive n’a pas donné son accord.')
  }, [driveKey])

  const consent = useCallback(async () => {
    try {
      const { url } = await unwrap(
        oidcControllerDrive({
          path: { provider: 'google' },
          body: {
            back: driveBackPath(
              window.location.href,
              window.location.origin,
              driveKey,
            ),
          },
          throwOnError: false,
        }),
      )
      window.location.assign(url)
    } catch {
      setOpened(false)
      setError('Google Drive ne répond pas.')
    }
  }, [driveKey])

  const take = useCallback(async (fileIds: string[]) => {
    setBusy(true)
    try {
      const files = await Promise.all(fileIds.map(fetchDriveFile))
      onFilesRef.current(files)
    } catch (err) {
      const status = err instanceof Error ? err.message : ''
      setError(
        status === '413'
          ? 'Plus de 10 Mo.'
          : status === '415'
            ? 'Ni CSV ni PDF.'
            : 'Fichier illisible depuis Google Drive.',
      )
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    if (!opened) return
    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return
      if (event.source !== frame.current?.contentWindow) return
      if (!isDriveMessage(event.data)) return
      const message = event.data
      switch (message.kind) {
        case 'consent':
          void consent()
          return
        case 'picked':
          setOpened(false)
          void take(message.fileIds)
          return
        case 'cancel':
          setOpened(false)
          return
        case 'error':
          setOpened(false)
          setError('Google Drive ne répond pas.')
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [opened, consent, take])

  const src = `/drive?${new URLSearchParams({
    pour: accept,
    ...(multiple ? { plusieurs: 'true' } : {}),
  }).toString()}`

  return {
    available,
    open: () => {
      setError(null)
      setOpened(true)
    },
    busy,
    error,
    sheet: available ? (
      <Sheet open={opened} onOpenChange={setOpened}>
        <SheetContent
          side={editorSide(isMobile)}
          className={
            isMobile
              ? FORM_SHEET_SCREEN
              : 'h-[min(40rem,calc(100svh-2rem))] gap-0 sm:max-w-2xl'
          }
        >
          <EditorHeader title="Google Drive" />
          {opened && (
            <iframe
              ref={frame}
              src={src}
              title="Google Drive"
              className="min-h-0 w-full flex-1 border-0"
            />
          )}
        </SheetContent>
      </Sheet>
    ) : null,
  }
}
