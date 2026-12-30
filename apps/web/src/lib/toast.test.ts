import { toast as sonner } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLookingAtExample } from './example'
import { toast } from './toast'

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() },
}))

describe('toast', () => {
  beforeEach(() => vi.stubGlobal('innerWidth', 320))
  afterEach(() => vi.unstubAllGlobals())

  it('puts what to do under what happened when the screen is small', () => {
    toast.error('Budget pas enregistré, réessayez')
    expect(sonner.error).toHaveBeenLastCalledWith('Budget pas enregistré', {
      description: 'Réessayez',
    })
  })

  it('keeps one line on a computer', () => {
    vi.stubGlobal('innerWidth', 1280)
    toast.error('Budget pas enregistré, réessayez')
    expect(sonner.error).toHaveBeenLastCalledWith(
      'Budget pas enregistré, réessayez',
    )
  })

  it('counts the room of « Annuler », and leaves a description as it is', () => {
    const action = { label: 'Annuler', onClick: vi.fn() }
    toast.success('Catégorie archivée · Vélo', { action })
    expect(sonner.success).toHaveBeenLastCalledWith('Catégorie archivée', {
      action,
      description: 'Vélo',
    })
    const options = { action, description: 'FAKEMART' }
    toast.success('Classée dans Abonnements', options)
    expect(sonner.success).toHaveBeenLastCalledWith(
      'Classée dans Abonnements',
      options,
    )
  })

  it('says « C’est un exemple » for what is not saved there (#1538)', () => {
    setLookingAtExample(true)
    toast.error('Budget pas enregistré, réessayez')
    setLookingAtExample(false)
    expect(sonner.info).toHaveBeenLastCalledWith('C’est un exemple', {
      id: 'example',
    })
  })
})
