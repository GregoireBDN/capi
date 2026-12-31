import { QUESTIONS } from '@capi/shared/questions'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { CarIcon, HouseIcon } from 'lucide-react'
import * as React from 'react'
import { expect, fn, screen, within } from 'storybook/test'

import { Button } from './button'
import { ConfirmDialog, QuestionMove } from './confirm-dialog'

const meta: Meta<typeof ConfirmDialog> = {
  title: 'Overlays/ConfirmDialog',
  component: ConfirmDialog,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'The one question before something goes: the thing’s icon, a title, two keys, one short line at most. Its words are a `Question` of `@capi/shared/questions`, the same as the phone app’s.',
      },
    },
  },
  argTypes: {
    question: { control: false, table: { category: 'Content' } },
    look: { control: false, table: { category: 'Content' } },
    art: { control: false, table: { category: 'Content' } },
    disabled: { control: 'boolean', table: { category: 'State' } },
    loading: { control: 'boolean', table: { category: 'State' } },
    onConfirm: { table: { category: 'Events' } },
  },
  render: function Render(args) {
    const [open, setOpen] = React.useState(false)
    return (
      <ConfirmDialog
        {...args}
        open={open}
        onOpenChange={setOpen}
        trigger={<Button>Ouvrir</Button>}
      />
    )
  },
}

export default meta
type Story = StoryObj<typeof ConfirmDialog>

export const Delete: Story = { args: { question: QUESTIONS.document() } }

export const WithOneLine: Story = {
  args: { question: QUESTIONS.undoImport({ added: 42, edited: 12 }) },
}

export const Stop: Story = {
  args: { question: QUESTIONS.bank('Banque fictive') },
}

export const NothingLost: Story = { args: { question: QUESTIONS.signOut() } }

const car = { name: 'Voiture', icon: CarIcon, color: 'var(--chart-3)' }
const house = { name: 'Logement', icon: HouseIcon, color: 'var(--chart-1)' }

function MoveExample() {
  const [open, setOpen] = React.useState(false)
  const [chosen, setChosen] = React.useState(false)
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={setOpen}
      onConfirm={() => setOpen(false)}
      question={{
        ...QUESTIONS.category(car.name),
        title: 'Où vont ses opérations\u00a0?',
      }}
      art={
        <QuestionMove
          from={car}
          count={153}
          to={chosen ? house : null}
          label="Déplacer vers"
          onChoose={() => setChosen(true)}
        />
      }
      disabled={!chosen}
      trigger={<Button>Ouvrir</Button>}
    />
  )
}

/** A category in use: its content goes somewhere first. */
export const MoveFirst: Story = { render: () => <MoveExample /> }

export const ConfirmFiresCallback: Story = {
  args: { question: QUESTIONS.document(), onConfirm: fn() },
  play: async ({ args, canvasElement, userEvent, step }) => {
    const canvas = within(canvasElement)
    await step('Open the question', async () => {
      await userEvent.click(canvas.getByRole('button', { name: 'Ouvrir' }))
      await expect(await screen.findByRole('dialog')).toBeVisible()
    })
    await step('« Supprimer » fires onConfirm', async () => {
      await userEvent.click(screen.getByRole('button', { name: 'Supprimer' }))
      await expect(args.onConfirm).toHaveBeenCalledOnce()
    })
  },
}
