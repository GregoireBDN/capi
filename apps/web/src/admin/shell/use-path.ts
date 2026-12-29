import { useRouterState } from '@tanstack/react-router'

export const usePath = () =>
  useRouterState({ select: (s) => s.location.pathname })
