import * as Linking from 'expo-linking'
import { router, usePathname, useRootNavigationState } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState, Platform } from 'react-native'
import {
  accountsQuery,
  queryClient,
  useDataLocked,
  useModules,
} from '#/lib/queries'
import { useWelcomeInTheWay } from '#/lib/welcome'
import { importsQuery, takesImports } from './queries'
import { startQueue } from './queue'
import { filesWait, forgetTaken, takeFiles } from './shared-files'
import { IMPORT, wayToImport } from './way-to-import'

/**
 * A statement shared from another app (#1640), Capi open, closed or locked:
 * Relevés opens and reads it as if it had been added there. Drawn under the
 * guards, so a file shared signed out waits for the sign-in; it also waits
 * for the welcome to end and for the data to be opened.
 */
export function SharedFiles() {
  return Platform.OS === 'ios' ? <Shared /> : null
}

/** Counts the times a file may have come: Capi opened with one, or back. */
function useComings(): [number, () => void] {
  const [comings, setComings] = useState(0)
  const came = useCallback(() => setComings((count) => count + 1), [])
  useEffect(() => {
    const link = Linking.addEventListener('url', came)
    const state = AppState.addEventListener('change', (now) => {
      if (now === 'active') came()
    })
    return () => {
      link.remove()
      state.remove()
    }
  }, [came])
  return [comings, came]
}

function Shared() {
  const [comings, came] = useComings()
  const path = usePathname()
  const navigating = Boolean(useRootNavigationState().key)
  const welcome = useWelcomeInTheWay()
  const locked = useDataLocked()
  const assistant = useModules()('assistant')
  const free = navigating && !welcome && !locked
  /** The page left for Relevés: left once, whatever comes meanwhile. */
  const left = useRef<string | null>(null)
  const reading = useRef(false)

  // Once per opening: this component is drawn again after a sign-in.
  useEffect(forgetOnce, [])

  useEffect(() => {
    if (!free || reading.current || !filesWait()) return
    const way = wayToImport(path)
    if (way === 'there') {
      left.current = null
      reading.current = true
      // Not read (no network): the page says so, the next return tries again.
      void readShared(assistant)
        .then(() => true)
        .catch(() => false)
        .then((read) => {
          reading.current = false
          // Another one shared meanwhile.
          if (read && filesWait()) came()
        })
      return
    }
    if (left.current === path) return
    left.current = path
    // A panel opened by a link has nothing under it: Relevés opens over it.
    if (way === 'close' && router.canDismiss()) router.dismissAll()
    else if (way === 'back') router.dismissTo(IMPORT)
    else router.push(IMPORT)
  }, [comings, came, path, free, assistant])

  return null
}

let forgotten = false
function forgetOnce() {
  if (forgotten) return
  forgotten = true
  try {
    forgetTaken()
  } catch {
    // The cache is the iPhone's to empty too.
  }
}

/** The files leave the iPhone's folder only once they can be read. */
async function readShared(assistant: boolean) {
  const [accounts, imports] = await Promise.all([
    queryClient.fetchQuery(accountsQuery),
    queryClient.fetchQuery(importsQuery),
  ])
  const files = await takeFiles()
  if (files.length === 0) return
  await startQueue(files, {
    accounts: accounts.filter(takesImports),
    imports,
    picked: null,
    assistant,
  })
}
