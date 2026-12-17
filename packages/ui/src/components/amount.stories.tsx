import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'

import { Amount } from './amount'

const meta = {
  title: 'Display/Amount',
  component: Amount,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'The one way an amount is shown (#1102): its sign (« + » and the typographic « − »), green for money in, the text colour otherwise (never red, #959), tabular figures that never break, and discreet mode (#888), which hides it.',
      },
    },
  },
  args: { cents: -1250 },
} satisfies Meta<typeof Amount>

export default meta
type Story = StoryObj<typeof meta>

/* Synthetic data only. */

export const Expense: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText('−12,50 €')).toBeInTheDocument()
  },
}

export const Income: Story = {
  args: { cents: 210000 },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('+2 100,00 €')).toBeInTheDocument()
  },
}

export const Variants: Story = {
  render: () => (
    <div className="grid gap-2 text-sm">
      <Amount cents={210000} whole />
      <Amount cents={-4500} whole="auto" />
      <Amount cents={-4550} whole="auto" />
      <Amount cents={4200} sign="none" tone="plain" approximate />
      <Amount cents={-30000} tone="muted" />
      <Amount cents={0} />
    </div>
  ),
}
