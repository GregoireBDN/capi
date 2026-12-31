import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '#/lib/auth-context'
import { pagePicture } from '#/lib/page-picture'
import type { Shown } from '#/lib/page-picture'

/** `undefined` while it is drawn, `null` when the browser could not. */
export type PagePicture = HTMLCanvasElement | null | undefined

/**
 * The picture of what was shown, drawn at each `take` while « Un retour » is
 * already over it; `forget` gives up the last one.
 */
export function usePagePicture() {
  const client = useQueryClient()
  const { user } = useAuth()
  const [picture, setPicture] = useState<PagePicture>()
  const drawing = useRef<AbortController>(null)

  const forget = useCallback(() => {
    drawing.current?.abort()
    setPicture(undefined)
  }, [])
  useEffect(() => () => drawing.current?.abort(), [])

  const take = useCallback(
    async (shown: Shown) => {
      const mine = new AbortController()
      drawing.current = mine
      const answers = client
        .getQueryCache()
        .getAll()
        .map((query): unknown => query.state.data)
      const drawn = await pagePicture(
        shown,
        [...answers, user],
        mine.signal,
      ).catch(() => null)
      if (!mine.signal.aborted) setPicture(drawn)
    },
    [client, user],
  )

  return { picture, take, forget }
}
