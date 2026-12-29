import type { Meta, StoryObj } from '@storybook/react-vite'
import { useEffect } from 'react'
import { expect, waitFor, within } from 'storybook/test'
import { toast } from 'sonner'

import { Button } from './button'
import { Toaster } from './sonner'

const meta = {
  title: 'Feedback/Toast (Sonner)',
  component: Toaster,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          "Toast notifications powered by [sonner](https://sonner.emilkowal.ski), the owner's « Bulle en haut » (#1628): a white bubble centred at the top of the screen, as wide as its words, a solid disc of its tone, one bold line, the action in blue text (44px to the touch), one at a time. Mount a single `<Toaster />` at the root, then call `toast()`, `toast.success()`, `toast.error()`, `toast.warning()`, `toast.info()`, `toast.loading()` or `toast.promise()` from anywhere. Few words, no full stop: « Budget enregistré », « Budget pas enregistré, réessayez ».",
      },
    },
  },
  decorators: [
    (Story, { args }) => (
      <>
        <Story />
        <Toaster {...args} />
      </>
    ),
  ],
} satisfies Meta<typeof Toaster>

export default meta
type Story = StoryObj<typeof meta>

const undo = { label: 'Annuler', onClick: () => undefined }

export const Variants: Story = {
  render: () => (
    <div className="flex flex-wrap gap-3">
      <Button
        onClick={() =>
          toast.success('Catégorie modifiée', {
            description: 'Courses · CARREFOUR MARKET',
            action: undo,
          })
        }
      >
        Succès avec « Annuler »
      </Button>
      <Button
        variant="secondary"
        outline
        onClick={() => toast.success('Budget enregistré')}
      >
        Succès
      </Button>
      <Button
        variant="danger"
        onClick={() => toast.error('Budget pas enregistré, réessayez')}
      >
        Erreur
      </Button>
      <Button
        variant="warning"
        onClick={() => toast.warning('Opération ajoutée, mais pas son reçu')}
      >
        Avertissement
      </Button>
      <Button variant="info" onClick={() => toast.info('Rien de nouveau')}>
        Information
      </Button>
      <Button
        variant="secondary"
        outline
        onClick={() =>
          toast('Nouvelle version', {
            action: { label: 'Recharger', onClick: () => undefined },
          })
        }
      >
        Nouvelle version
      </Button>
      <Button
        variant="secondary"
        outline
        onClick={() => {
          const promise = new Promise((resolve) => setTimeout(resolve, 2000))
          toast.promise(promise, {
            loading: 'Import en cours…',
            success: 'Import terminé',
            error: 'Import impossible',
          })
        }}
      >
        Chargement
      </Button>
    </div>
  ),
}

/** Every kind at once; the app shows one at a time (#1628). */
export const AllKinds: Story = {
  parameters: { layout: 'fullscreen' },
  render: function AllKinds() {
    useEffect(() => {
      const keep = { duration: Infinity }
      const timer = setTimeout(() => {
        toast.loading('Import en cours…', { ...keep, id: 'loading' })
        toast('Nouvelle version', {
          ...keep,
          id: 'version',
          action: { label: 'Recharger', onClick: () => undefined },
        })
        toast.warning('Opération ajoutée, mais pas son reçu', {
          ...keep,
          id: 'conflict',
        })
        toast.error('Budget pas enregistré, réessayez', {
          ...keep,
          id: 'error',
        })
        toast.success('Budget enregistré', { ...keep, id: 'budget' })
        toast.success('Catégorie modifiée', {
          ...keep,
          id: 'category',
          description: 'Courses · CARREFOUR MARKET',
          action: undo,
        })
      }, 100)
      return () => {
        clearTimeout(timer)
        toast.dismiss()
      }
    }, [])
    return <div className="bg-background min-h-svh" />
  },
  args: { expand: true, visibleToasts: 6 },
}

export const ClickShowsToast: Story = {
  render: () => (
    <Button onClick={() => toast.success('Enregistré')}>Afficher</Button>
  ),
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement)
    // The Toaster renders outside the story's canvas.
    const body = within(canvasElement.ownerDocument.body)
    await userEvent.click(canvas.getByRole('button', { name: /afficher/i }))
    // The toast fades in (opacity 0 on its first frame): wait for it.
    const title = await body.findByText(/enregistré/i)
    await waitFor(() => expect(title).toBeVisible())
  },
}
