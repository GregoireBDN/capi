import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useRef, useState } from 'react'
import { useAuth } from '#/lib/auth-context'
import { pagePicture, whatIsShown } from '#/lib/page-picture'

/** The panel slides in first: drawing the page takes the browser's time. */
const AFTER_PANEL_MS = 450

/** `undefined` while it is drawn, `null` when the browser could not. */
export type PagePicture = HTMLCanvasElement | null | undefined

/**
 * The picture of what is shown, drawn again at each `take`, called before the
 * panel that shows it opens.
 */
export function usePagePicture() {
  const client = useQueryClient()
  const { user } = useAuth()
  const [picture, setPicture] = useState<PagePicture>()
  const turn = useRef(0)

  const take = useCallback(async () => {
    turn.current += 1
    const mine = turn.current
    setPicture(undefined)
    const shown = whatIsShown()
    await new Promise((done) => window.setTimeout(done, AFTER_PANEL_MS))
    const answers = client
      .getQueryCache()
      .getAll()
      .map((query): unknown => query.state.data)
    const drawn = await pagePicture(shown, [...answers, user]).catch(() => null)
    if (mine === turn.current) setPicture(drawn)
  }, [client, user])

  return { picture, take }
}
