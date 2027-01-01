import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useCallback } from 'react'
import { useAuth } from '#/lib/auth-context'
import { DRAFTS_KEY } from '#/lib/drafts'
import { setReadsAloud } from '#/lib/read-aloud'
import { ROUTES } from '#/lib/routes'

/**
 * Signs out and opens the sign-in page: the one sign-out of the app, shared
 * by the computer's account menu and the phone's Réglages row (#714). `logout()` calls the
 * API (cookies cleared) and drops the cached
 * current user; a text whose save failed (#1283) goes too.
 */
export function useSignOut(): () => Promise<void> {
  const { logout } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  return useCallback(async () => {
    await logout()
    // Said aloud for the one who chose it, never for who comes next.
    setReadsAloud(false)
    queryClient.removeQueries({ queryKey: [DRAFTS_KEY] })
    await navigate({ to: ROUTES.auth })
  }, [logout, navigate, queryClient])
}
