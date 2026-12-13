import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { AssistantOff } from '#/test/assistant-off'
import { StatementSource } from './StatementSource'

describe('StatementSource (#1053)', () => {
  it('says « lu par Claude » for an assistant’s statement, « importé » while « Assistant IA » is off', () => {
    const { unmount } = render(
      <p>
        <StatementSource source="mcp" />
      </p>,
    )
    expect(screen.getByText('lu par Claude')).toBeInTheDocument()
    unmount()
    render(
      <AssistantOff>
        <p>
          <StatementSource source="mcp" />
          {' · '}
          <StatementSource source="manual" />
        </p>
      </AssistantOff>,
    )
    expect(screen.getByText('importé · saisi')).toBeInTheDocument()
  })
})
