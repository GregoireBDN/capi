import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useCallback } from 'react'
import { useAuth } from '#/lib/auth-context'
import { DRAFTS_KEY } from '#/lib/drafts'
import { mayLeave, wipeQueue } from '#/lib/offline/queue'
import { ROUTES } from '#/lib/routes'

/**
 * Signs out and opens the sign-in page: the one sign-out of the app, shared
 * by the computer's account menu and the phone's Réglages row (#714). `logout()` calls the
 * API (cookies cleared, `Clear-Site-Data: "cache"`) and drops the cached
 * current user. What waits on this phone to be sent (#1294) is asked about
 * first, then wiped with its key; a text whose save failed (#1283) goes too.
 */
export function useSignOut(): () => Promise<void> {
  const { logout } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  return useCallback(async () => {
    if (!(await mayLeave())) return
    await wipeQueue().catch(() => undefined)
    await logout()
    queryClient.removeQueries({ queryKey: [DRAFTS_KEY] })
    await navigate({ to: ROUTES.auth })
  }, [logout, navigate, queryClient])
}
