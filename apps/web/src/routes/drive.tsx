import { checkedSearch } from '#/lib/checked-search'
import { createFileRoute } from '@tanstack/react-router'
import { Spinner } from '@capi/ui'
import { useEffect } from 'react'
import { driveControllerPicker } from '#/api'
import {
  DRIVE_MESSAGE_SOURCE,
  DRIVE_MIME_TYPES,
  isDriveAccept,
} from '#/components/drive'
import type { DriveAccept, DriveMessage } from '#/components/drive'
import { unwrap } from '#/lib/queries'

/**
 * Google Drive's file chooser (#898), framed by an import screen. The one
 * page of the app that loads anything from Google: its CSP lets in
 * Google's Picker script and frames and lets the app frame it
 * (`lib/security-headers.ts`, `DRIVE_PICKER_PATH`), and only after the
 * person tapped « Drive ». It never reads a file: it tells the screen
 * which ones were picked, and the screen fetches them through the API.
 */
export const Route = createFileRoute('/drive')({
  validateSearch: checkedSearch((search: Record<string, unknown>) => ({
    pour: isDriveAccept(search['pour']) ? search['pour'] : ('releve' as const),
    plusieurs: search['plusieurs'] === true || search['plusieurs'] === 'true',
  })),
  head: () => ({ meta: [{ name: 'robots', content: 'noindex' }] }),
  component: DrivePickerPage,
})

/** The parts of Google's loader and Picker this page uses. */
interface GooglePicker {
  PickerBuilder: new () => PickerBuilder
  DocsView: new (viewId?: string) => DocsView
  ViewId: { DOCS: string }
  Feature: { NAV_HIDDEN: string; MULTISELECT_ENABLED: string }
  Action: { PICKED: string; CANCEL: string }
}
interface DocsView {
  setMimeTypes: (types: string) => DocsView
  setIncludeFolders: (include: boolean) => DocsView
  setSelectFolderEnabled: (enabled: boolean) => DocsView
  setMode: (mode: string) => DocsView
}
interface PickerBuilder {
  addView: (view: DocsView) => PickerBuilder
  setOAuthToken: (token: string) => PickerBuilder
  setDeveloperKey: (key: string) => PickerBuilder
  setAppId: (id: string) => PickerBuilder
  setOrigin: (origin: string) => PickerBuilder
  setLocale: (locale: string) => PickerBuilder
  setSize: (width: number, height: number) => PickerBuilder
  enableFeature: (feature: string) => PickerBuilder
  setCallback: (callback: (data: PickerResult) => void) => PickerBuilder
  build: () => { setVisible: (visible: boolean) => void }
}
interface PickerResult {
  action: string
  docs?: { id?: unknown }[]
}
interface GoogleGlobals {
  gapi?: { load: (name: string, callback: () => void) => void }
  google?: { picker?: GooglePicker }
}

const LOADER_URL = 'https://apis.google.com/js/api.js'

/** A message without its `source` (each kind kept apart). */
type Told = DriveMessage extends infer M
  ? M extends DriveMessage
    ? Omit<M, 'source'>
    : never
  : never

function tell(message: Told) {
  if (window.parent === window) return
  window.parent.postMessage(
    { source: DRIVE_MESSAGE_SOURCE, ...message },
    window.location.origin,
  )
}

/** Google's loader, once. */
function loadLoader(): Promise<void> {
  const globals = window as unknown as GoogleGlobals
  if (globals.gapi) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = LOADER_URL
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Google loader'))
    document.head.append(script)
  })
}

async function openPicker(pour: DriveAccept, plusieurs: boolean) {
  const picker = await unwrap(driveControllerPicker({ throwOnError: false }))
  if (!picker.available || !picker.apiKey || !picker.appId) {
    tell({ kind: 'error' })
    return
  }
  if (!picker.accessToken) {
    // Google first: the screen sends the whole page there and back.
    tell({ kind: 'consent' })
    return
  }
  await loadLoader()
  const globals = window as unknown as GoogleGlobals
  await new Promise<void>((resolve) => globals.gapi!.load('picker', resolve))
  const google = globals.google?.picker
  if (!google) throw new Error('Google Picker')

  const view = new google.DocsView(google.ViewId.DOCS)
    .setMimeTypes(DRIVE_MIME_TYPES[pour])
    .setIncludeFolders(true)
    .setSelectFolderEnabled(false)
    .setMode('list')
  let builder = new google.PickerBuilder()
    .addView(view)
    .setOAuthToken(picker.accessToken)
    .setDeveloperKey(picker.apiKey)
    .setAppId(picker.appId)
    .setOrigin(window.location.origin)
    .setLocale('fr')
    .setSize(window.innerWidth, window.innerHeight)
    .enableFeature(google.Feature.NAV_HIDDEN)
    .setCallback((data) => {
      if (data.action === google.Action.PICKED) {
        const fileIds = (data.docs ?? [])
          .map((doc) => doc.id)
          .filter((id): id is string => typeof id === 'string')
        tell(
          fileIds.length > 0 ? { kind: 'picked', fileIds } : { kind: 'cancel' },
        )
      } else if (data.action === google.Action.CANCEL) {
        tell({ kind: 'cancel' })
      }
    })
  if (plusieurs)
    builder = builder.enableFeature(google.Feature.MULTISELECT_ENABLED)
  builder.build().setVisible(true)
}

function DrivePickerPage() {
  const { pour, plusieurs } = Route.useSearch()
  useEffect(() => {
    openPicker(pour, plusieurs).catch(() => tell({ kind: 'error' }))
  }, [pour, plusieurs])
  return (
    <div className="grid min-h-dvh place-items-center" role="status">
      <Spinner className="size-8" />
      <span className="sr-only">Ouverture de Google Drive…</span>
    </div>
  )
}
