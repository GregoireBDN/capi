import * as React from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, screen, within } from 'storybook/test'

import { Button } from './button'
import { Input } from './input'
import { PANEL_FIRST_ROW } from './panel-close'
import { PanelCorners } from './panel-keys'
import { SheetSteps } from './sheet-steps'
import {
  Sheet,
  SheetBar,
  SheetBarAction,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from './sheet'

const meta = {
  title: 'Overlays/Sheet',
  component: Sheet,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'Panel built on Radix `Dialog`. Slide-in from `top`, `right`, `bottom`, or `left` via `side` on `SheetContent`; `editor` is a phone editor, from the bottom, as tall as its content (#1308) and `center` is the same editor as a modal in the middle of the page (wider screens, #394).',
      },
    },
  },
} satisfies Meta<typeof Sheet>

export default meta
type Story = StoryObj<typeof meta>

export const Right: Story = {
  render: () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="secondary" outline>
          Right Sheet
        </Button>
      </SheetTrigger>
      <SheetContent side="right">
        <SheetHeader>
          <SheetTitle>Sheet Title</SheetTitle>
          <SheetDescription>
            This is a sheet sliding from the right.
          </SheetDescription>
        </SheetHeader>
        <div className="p-4">
          <p className="text-sm text-muted-foreground">
            Sheet content goes here. You can put forms, navigation, or any
            content.
          </p>
        </div>
        <SheetFooter>
          <Button fullWidth>Save</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  ),
}

export const Left: Story = {
  render: () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="secondary" outline>
          Left Sheet
        </Button>
      </SheetTrigger>
      <SheetContent side="left">
        <SheetHeader>
          <SheetTitle>Navigation</SheetTitle>
          <SheetDescription>Browse sections.</SheetDescription>
        </SheetHeader>
        <div className="space-y-2 p-4">
          <Button ghost fullWidth className="justify-start">
            Home
          </Button>
          <Button ghost fullWidth className="justify-start">
            Settings
          </Button>
          <Button ghost fullWidth className="justify-start">
            Profile
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  ),
}

export const Bottom: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'A bottom sheet has a grabber, never a ✕ (#1165, « B · Aérée »): slide it down from the grabber or the bar to close it (past 30 % of its height or a flick; a short drag springs back). The grabber is its « Fermer » button; Escape and a tap outside close it too.',
      },
    },
  },
  render: () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="secondary" outline>
          Bottom Sheet
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom" className="pb-8">
        <SheetBar
          title="Courses"
          action={<SheetBarAction label="Enregistrer" />}
        />
        <SheetDescription className="px-4">
          Slide me down from the top.
        </SheetDescription>
      </SheetContent>
    </Sheet>
  ),
  play: async ({ canvasElement, userEvent, step }) => {
    const canvas = within(canvasElement)
    await step('Open the sheet', async () => {
      await userEvent.click(
        canvas.getByRole('button', { name: /bottom sheet/i }),
      )
      await expect(await screen.findByText(/slide me down/i)).toBeVisible()
    })
    await step('One « Fermer », the grabber, which closes it', async () => {
      const close = screen.getByRole('button', { name: 'Fermer' })
      await expect(close).toHaveAttribute('data-slot', 'sheet-grabber')
      await userEvent.click(close)
      await expect(screen.queryByText(/slide me down/i)).toBeNull()
    })
  },
}

export const BottomWithWideContent: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'A bottom sheet clips horizontal overflow: content wider than the screen (here a 150% wide box) never lets the sheet pan sideways under the finger. Scrolling its content never scrolls the page behind it.',
      },
    },
  },
  render: () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button>Open wide sheet</Button>
      </SheetTrigger>
      <SheetContent side="bottom">
        <SheetHeader>
          <SheetTitle>Wide content</SheetTitle>
          <SheetDescription>Cannot be dragged sideways.</SheetDescription>
        </SheetHeader>
        <div className="mx-4 mb-4 h-10 w-[150%] rounded-lg bg-muted" />
      </SheetContent>
    </Sheet>
  ),
  play: async ({ canvasElement, userEvent, step }) => {
    const canvas = within(canvasElement)
    await step('Open the sheet', async () => {
      await userEvent.click(
        canvas.getByRole('button', { name: /open wide sheet/i }),
      )
      await expect(await screen.findByText(/wide content/i)).toBeVisible()
    })
    await step('Horizontal overflow is clipped', async () => {
      const sheet = screen.getByRole('dialog')
      await expect(getComputedStyle(sheet).overflowX).toBe('hidden')
    })
  },
}

export const OpenCloseInteraction: Story = {
  render: () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button>Open sheet</Button>
      </SheetTrigger>
      <SheetContent side="right">
        <SheetHeader>
          <SheetTitle>Side panel</SheetTitle>
          <SheetDescription>Press Escape to close.</SheetDescription>
        </SheetHeader>
      </SheetContent>
    </Sheet>
  ),
  play: async ({ canvasElement, userEvent, step }) => {
    const canvas = within(canvasElement)
    await step('Open the sheet', async () => {
      await userEvent.click(canvas.getByRole('button', { name: /open sheet/i }))
      await expect(await screen.findByText(/side panel/i)).toBeVisible()
    })
    await step('Escape closes the sheet', async () => {
      await userEvent.keyboard('{Escape}')
      await expect(screen.queryByText(/side panel/i)).toBeNull()
    })
  },
}

export const Screen: Story = {
  parameters: {
    viewport: { defaultViewport: 'mobile2' },
    docs: {
      description: {
        story:
          'An editor on phones (#385, #1308), as tall as its content: `side="editor"`, `SheetBar` on top (the grabber, the title, the round main action `SheetBarAction`, greyed out while it cannot be used), the content scrolling in a body marked `data-sheet-scroll`. It opens without the keyboard; the keyboard covers its end and never moves it.',
      },
    },
  },
  render: function ScreenStory() {
    const [value, setValue] = React.useState('')
    return (
      <Sheet>
        <SheetTrigger asChild>
          <Button>Open editor</Button>
        </SheetTrigger>
        <SheetContent side="editor">
          <SheetBar
            title="Mettre à jour la valeur"
            description="Valeur du compte en fin de journée."
            action={
              <SheetBarAction
                label="Enregistrer"
                disabled={value.trim() === ''}
              />
            }
          />
          <div
            data-sheet-scroll=""
            className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4"
          >
            <label className="block space-y-2 text-sm font-medium">
              <span>Valeur</span>
              <Input
                inputMode="decimal"
                value={value}
                onChange={(event) => setValue(event.target.value)}
              />
            </label>
          </div>
        </SheetContent>
      </Sheet>
    )
  },
  play: async ({ canvasElement, userEvent, step }) => {
    const canvas = within(canvasElement)
    await step('Opens without focusing its field', async () => {
      await userEvent.click(
        canvas.getByRole('button', { name: /open editor/i }),
      )
      const field = await screen.findByRole('textbox')
      await expect(field).not.toHaveFocus()
      await expect(
        screen.getByRole('button', { name: 'Enregistrer' }),
      ).toBeDisabled()
    })
    await step('The main action is on once the field is typed', async () => {
      await userEvent.type(screen.getByRole('textbox'), '12,5')
      await expect(
        screen.getByRole('button', { name: 'Enregistrer' }),
      ).toBeEnabled()
    })
    await step('The round ✕ closes it', async () => {
      await userEvent.click(screen.getByRole('button', { name: 'Fermer' }))
      await expect(screen.queryByRole('textbox')).toBeNull()
    })
  },
}

const CENTER_STEPS = [
  { key: 'who', label: 'Qui a payé', icon: <span aria-hidden>1</span> },
  { key: 'bill', label: 'Addition', icon: <span aria-hidden>2</span> },
] as const

export const Center: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'An editor on a wider screen (#394): `side="center"`, a modal in the middle of the page rather than a panel beside it, built like the one of a phone (`SheetBar` with ‹ / ✕, the steps, the round main action; the content scrolls in a body marked `data-sheet-scroll`). A toast\'s « Annuler » stays clickable over it. As tall as its content up to the window\'s.',
      },
    },
  },
  render: function CenterStory() {
    const [step, setStep] = React.useState<'who' | 'bill'>('who')
    const [value, setValue] = React.useState('')
    return (
      <Sheet onOpenChange={() => setStep('who')}>
        <SheetTrigger asChild>
          <Button>Open stepped editor</Button>
        </SheetTrigger>
        <SheetContent side="center">
          <SheetBar
            title="Quelqu’un a payé pour moi"
            description={`Étape ${step === 'who' ? 1 : 2} sur 2`}
            steps={
              <SheetSteps
                steps={CENTER_STEPS}
                current={step}
                onSelect={(key) => setStep(key as 'who' | 'bill')}
              />
            }
            onBack={step === 'bill' ? () => setStep('who') : undefined}
            action={
              <SheetBarAction
                label={step === 'who' ? 'Suivant' : 'Ajouter'}
                disabled={step === 'bill' && value.trim() === ''}
                onClick={() => setStep('bill')}
              />
            }
          />
          <div
            data-sheet-scroll=""
            className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4"
          >
            {step === 'who' ? (
              <p className="text-sm">Sam</p>
            ) : (
              <label className="block space-y-2 text-sm font-medium">
                <span>Addition</span>
                <Input
                  inputMode="decimal"
                  value={value}
                  onChange={(event) => setValue(event.target.value)}
                />
              </label>
            )}
          </div>
        </SheetContent>
      </Sheet>
    )
  },
  play: async ({ canvasElement, userEvent, step }) => {
    const canvas = within(canvasElement)
    await step('Opens in the middle of the page', async () => {
      await userEvent.click(
        canvas.getByRole('button', { name: /open stepped editor/i }),
      )
      const dialog = await screen.findByRole('dialog')
      await expect(dialog).toHaveAttribute('data-side', 'center')
    })
    await step('Moves on, then back with ‹', async () => {
      await userEvent.click(screen.getByRole('button', { name: 'Suivant' }))
      await expect(screen.getByRole('textbox')).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Retour' }))
      await expect(screen.queryByRole('textbox')).toBeNull()
    })
    await step('The round ✕ closes it', async () => {
      await userEvent.click(screen.getByRole('button', { name: 'Fermer' }))
      await expect(screen.queryByRole('dialog')).toBeNull()
    })
  },
}

/** Where the panel's ‹ sits, from the panel's own corner. */
function backKeyPlace() {
  const key = screen.getByRole('button', { name: 'Retour' })
  const panel = key.closest('[data-slot=sheet-content]')!
  const [at, from] = [key, panel].map((e) => e.getBoundingClientRect())
  return [at.left - from.left, at.top - from.top].map(Math.round)
}

export const WayBack: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'The top of a panel (#1707, the owner’s « En haut à gauche »): ‹ always at the top left, at the same place in every panel, the title in the middle, ✕ at the top right on a wider screen. `SheetBar` draws them; a body without a title (a money card, its badge in the middle) puts `PanelCorners` in its first row, `PANEL_FIRST_ROW` from the top.',
      },
    },
  },
  render: function WayBackStory() {
    const [page, setPage] = React.useState<'card' | 'icons'>('card')
    return (
      <Sheet onOpenChange={() => setPage('card')}>
        <SheetTrigger asChild>
          <Button>Ouvrir la ligne</Button>
        </SheetTrigger>
        <SheetContent side="center" aria-describedby={undefined}>
          {page === 'icons' && (
            <SheetBar title="Icône" onBack={() => setPage('card')} />
          )}
          <div
            data-sheet-scroll=""
            className={page === 'card' ? `${PANEL_FIRST_ROW} px-4 pb-6` : 'p-4'}
          >
            {page === 'card' ? (
              <div className="relative pt-[50px]">
                <SheetTitle className="sr-only">Avion</SheetTitle>
                <PanelCorners onBack={() => {}} />
                <Button fullWidth onClick={() => setPage('icons')}>
                  Changer l’icône
                </Button>
              </div>
            ) : (
              <p className="text-sm">Les icônes</p>
            )}
          </div>
        </SheetContent>
      </Sheet>
    )
  },
  play: async ({ canvasElement, userEvent, step }) => {
    const canvas = within(canvasElement)
    let place: number[] = []
    await step('‹ sits above the card', async () => {
      await userEvent.click(
        canvas.getByRole('button', { name: 'Ouvrir la ligne' }),
      )
      await screen.findByRole('button', { name: 'Retour' })
      place = backKeyPlace()
    })
    await step('and at the same place beside a title', async () => {
      await userEvent.click(
        screen.getByRole('button', { name: 'Changer l’icône' }),
      )
      await screen.findByText('Les icônes')
      await expect(backKeyPlace()).toEqual(place)
    })
  },
}
