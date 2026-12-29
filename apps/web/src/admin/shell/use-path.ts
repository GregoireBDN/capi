import { useRouterState } from '@tanstack/react-router'
import type { AdminPath } from '../paths'

const usePath = () =>
  useRouterState({ select: (s) => s.location.pathname })

/** On this page or one under it: « Temps passé » is in Accueil. */
export const useIsOn = () => {
  const path = usePath()
  return (to: AdminPath) => path === to || path.startsWith(`${to}/`)
}
