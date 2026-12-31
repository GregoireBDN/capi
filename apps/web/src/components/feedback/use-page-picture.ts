import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useRef, useState } from 'react'
import { useAuth } from '#/lib/auth-context'
import { pagePicture, whatIsShown } from '#/lib/page-picture'

/** A slow phone opens « Un retour » before its picture is drawn. */
const LONGEST_WAIT_MS = 900

/** `undefined` while it is drawn, `null` when the browser could not. */
export type PagePicture = HTMLCanvasElement | null | undefined

/**
 * The picture of what is shown, drawn again at each `take`: over once it is
 * drawn, or once one has waited enough for it.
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
    const answers = client
      .getQueryCache()
      .getAll()
      .map((query): unknown => query.state.data)
    const drawing = pagePicture(shown, [...answers, user])
      .catch(() => null)
      .then((drawn) => {
        if (mine === turn.current) setPicture(drawn)
      })
    await Promise.race([
      drawing,
      new Promise((done) => window.setTimeout(done, LONGEST_WAIT_MS)),
    ])
  }, [client, user])

  return { picture, take }
}
