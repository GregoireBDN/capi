import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { EnvironmentStrip } from './EnvironmentBadge'

function strip() {
  return document.querySelector('[data-env-strip]')
}

describe('EnvironmentStrip', () => {
  it('shows the time the running version was built, in Paris', () => {
    render(
      <EnvironmentStrip
        environment="staging"
        builtAt="2026-12-11T14:38:00.000Z"
      />,
    )
    expect(strip()).toHaveTextContent('Staging· version du 11 déc. 15:38')
    expect(document.querySelector('[data-build-time]')).toHaveAttribute(
      'datetime',
      '2026-12-11T14:38:00.000Z',
    )
  })

  it('shows the name alone without a build time (pnpm dev)', () => {
    render(<EnvironmentStrip environment="local" builtAt={null} />)
    expect(strip()).toHaveTextContent(/^Développement$/)
    expect(document.querySelector('[data-build-time]')).toBeNull()
  })

  it('shows nothing on production', () => {
    render(
      <EnvironmentStrip
        environment="production"
        builtAt="2026-12-11T14:38:00.000Z"
      />,
    )
    expect(strip()).toBeNull()
  })
})
