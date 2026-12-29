import * as Linking from 'expo-linking'
import { router, usePathname, useRootNavigationState } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState, Platform } from 'react-native'
import { useDataLocked } from '#/lib/queries'
import { useWelcomeInTheWay } from '#/lib/welcome'
import { moveProgress, openProgress, useProgress } from '#/filing/progress'
import {
  filesCame,
  findGathered,
  forgetRead,
  gatherFiles,
  useGathered,
} from '#/filing/shared-files'
import { ARRIVAL, wayToArrival } from './way-to-arrival'

/**
 * A file shared from another app (#1640), Capi open, closed or locked:
 * « Documents importés » opens over the page open, with those shared before,
 * and again at the next opening until « Continuer » or « Annuler l'import ».
 * Drawn under the guards, so a file shared signed out waits for the sign-in;
 * it also waits for the welcome to end and for the data to be opened.
 */
export function SharedFiles({ userId }: { userId: string }) {
  return Platform.OS === 'ios' ? <Shared userId={userId} /> : null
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

function Shared({ userId }: { userId: string }) {
  const [comings, came] = useComings()
  const path = usePathname()
  const navigating = Boolean(useRootNavigationState().key)
  const welcome = useWelcomeInTheWay()
  const locked = useDataLocked()
  const free = navigating && !welcome && !locked
  const { stage } = useProgress()
  const gathered = useGathered().length > 0
  const arriving = stage === 'arrival' && gathered && free
  /** The page left for the list: left once, whatever comes meanwhile. */
  const left = useRef<string | null>(null)
  const gathering = useRef(false)

  useEffect(() => {
    forgetOnce()
    findGathered(userId)
    openProgress(userId)
  }, [userId])

  useEffect(() => {
    if (!free || gathering.current || !filesCame()) return
    gathering.current = true
    void gatherFiles(userId).then((count) => {
      gathering.current = false
      if (count === 0) return
      moveProgress({ stage: 'arrival' })
      // Another one shared meanwhile.
      if (filesCame()) came()
    })
  }, [comings, came, free, userId])

  useEffect(() => {
    const way = wayToArrival(path)
    if (!arriving || way === 'there') {
      left.current = null
      return
    }
    if (left.current === path) return
    left.current = path
    // A panel opened by a link has nothing under it: the list opens over it.
    if (way === 'close' && router.canDismiss()) router.dismissAll()
    else router.push(ARRIVAL)
  }, [arriving, path])

  return null
}

let forgotten = false
/** Once per opening: this component is drawn again after a sign-in. */
function forgetOnce() {
  if (forgotten) return
  forgotten = true
  try {
    forgetRead()
  } catch {
    // The cache is the iPhone's to empty too.
  }
}
