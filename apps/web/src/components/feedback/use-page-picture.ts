import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useRef, useState } from 'react'
import { useAuth } from '#/lib/auth-context'
import { pagePicture } from '#/lib/page-picture'

/** The panel slides in first: drawing the page takes the browser's time. */
const AFTER_PANEL_MS = 450

/** `undefined` while it is drawn, `null` when the browser could not. */
export type PagePicture = HTMLCanvasElement | null | undefined

/** The picture of the page shown, drawn again at each `take`. */
export function usePagePicture() {
  const client = useQueryClient()
  const { user } = useAuth()
  const [picture, setPicture] = useState<PagePicture>()
  const turn = useRef(0)

  const take = useCallback(async () => {
    turn.current += 1
    const mine = turn.current
    setPicture(undefined)
    await new Promise((done) => window.setTimeout(done, AFTER_PANEL_MS))
    const page = document.querySelector<HTMLElement>('[data-app-shell]')
    const answers = client
      .getQueryCache()
      .getAll()
      .map((query): unknown => query.state.data)
    const drawn = page
      ? await pagePicture(page, [...answers, user]).catch(() => null)
      : null
    if (mine === turn.current) setPicture(drawn)
  }, [client, user])

  return { picture, take }
}
