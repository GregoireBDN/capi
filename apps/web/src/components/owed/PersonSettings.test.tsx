import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ContactOwedDto } from '#/api/types.gen'
import { ok, renderWithClient } from '#/components/import/test-fixtures'
import { PersonSettings } from './PersonSettings'

const api = vi.hoisted(() => ({ contactsControllerUpdate: vi.fn() }))
vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children?: ReactNode }) => <a href="/">{children}</a>,
}))

/** Camille, nothing owed either way. Synthetic. */
const CAMILLE = 'a0000000-0000-4000-8000-000000000003'
const person = (direction?: 'debit' | 'credit') =>
  ({
    contact: { id: CAMILLE, name: 'Camille', alwaysPayAhead: false },
    sharedItems: direction ? [{ direction }] : [],
  }) as unknown as ContactOwedDto
const show = (data: ContactOwedDto) =>
  renderWithClient(<PersonSettings data={data} sharedMarks="Courses" />)

describe('PersonSettings', () => {
  beforeEach(() => {
    api.contactsControllerUpdate.mockResolvedValue(ok({ id: CAMILLE }))
  })

  it('turns « Régler d’avance » on once they share a debit each month', async () => {
    show(person('debit'))
    await userEvent.click(
      screen.getByRole('switch', { name: 'Régler d’avance' }),
    )
    expect(api.contactsControllerUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { id: CAMILLE },
        body: { alwaysPayAhead: true },
      }),
    )
  })

  it('always leads to what is shared, without a figure', () => {
    show(person('credit'))
    expect(screen.getByRole('link')).toHaveTextContent('PartageCourses')
    expect(screen.queryByRole('switch')).toBeNull()
  })
})
