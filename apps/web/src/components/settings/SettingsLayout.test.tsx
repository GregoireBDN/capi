import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

const location = vi.hoisted(() => ({ pathname: '/settings' }))
// The screen the layout shows: a page with its `PageHeader`.
const screenPage = vi.hoisted(() => ({
  Component: (() => null) as () => ReactNode,
}))

vi.mock('#/lib/auth-context', () => ({ useAuth: () => ({}) }))
// The list beside the screens on a computer has its own tests.
vi.mock('#/components/settings/SettingsNav', () => ({
  SettingsNav: () => null,
}))
vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (options: object) => ({
    ...options,
    useRouteContext: () => ({ user: { role: 'user' } }),
  }),
  useRouterState: ({
    select,
  }: {
    select: (state: { location: typeof location }) => unknown
  }) => select({ location }),
  Outlet: () => {
    const Page = screenPage.Component
    return <Page />
  },
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => {
    const { params: _p, search: _s, ...rest } = props as Record<string, unknown>
    return (
      <a href={to} {...rest}>
        {children}
      </a>
    )
  },
}))

const { PageHeader } = await import('#/components/app-shell/PageHeader')
screenPage.Component = () => <PageHeader title="Sécurité" />
const { Route } = await import('#/routes/_app/_settings')
const Layout = (Route as unknown as { component: () => ReactNode }).component

describe('settings layout', () => {
  it('has no way back on the Réglages list', () => {
    location.pathname = '/settings'
    render(<Layout />)
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('goes back to Réglages from its screens, with the one back link (#324)', () => {
    location.pathname = '/settings/security'
    render(<Layout />)
    // Given to the screen's `PageHeader` (#404), above its title
    // (`PageBack`, #957).
    expect(
      screen.getByRole('link', { name: 'Retour à Réglages' }),
    ).toHaveAttribute('href', '/settings')
  })
})
